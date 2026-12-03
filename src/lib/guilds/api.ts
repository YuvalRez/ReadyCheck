import type { User } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from "firebase/firestore";

import { db } from "@/lib/firebase/client";
import { displayNameFor } from "@/lib/firebase/users";
import type { GuildRole } from "./types";

// Ambiguous characters (I, O, 0, 1) are excluded so codes survive being read
// out loud or typed on a phone.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;

export class GuildError extends Error {}

export function generateInviteCode(length = CODE_LENGTH) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);

  let code = "";
  for (let i = 0; i < length; i += 1) {
    code += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length];
  }

  return code;
}

export function normalizeInviteCode(raw: string) {
  return raw.trim().toUpperCase();
}

export type CreateGuildInput = {
  name: string;
  description?: string;
};

export async function createGuild(user: User, input: CreateGuildInput) {
  const guildRef = doc(collection(db, "guilds"));
  const inviteCode = generateInviteCode();
  const inviteRef = doc(db, "invites", inviteCode);
  const memberRef = doc(db, "guilds", guildRef.id, "members", user.uid);
  const mirrorRef = doc(db, "users", user.uid, "guilds", guildRef.id);

  const displayName = displayNameFor(user);
  const description = input.description?.trim() || null;

  try {
    await runTransaction(db, async (transaction) => {
      transaction.set(guildRef, {
        name: input.name.trim(),
        description,
        ownerId: user.uid,
        inviteCode,
        nudgeCooldownSeconds: 120,
        noticeCooldownSeconds: 120,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      transaction.set(inviteRef, {
        guildId: guildRef.id,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });

      transaction.set(memberRef, {
        role: "owner",
        displayName,
        photoURL: user.photoURL ?? null,
        joinedAt: serverTimestamp(),
      });

      transaction.set(mirrorRef, {
        guildId: guildRef.id,
        joinedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    // A code collision aborts the transaction; retrying is safe and rare.
    throw new GuildError(
      error instanceof Error
        ? error.message
        : "Could not create the guild. Please try again.",
    );
  }

  return { guildId: guildRef.id, inviteCode };
}

export async function joinGuildWithCode(user: User, rawCode: string) {
  const code = normalizeInviteCode(rawCode);
  const inviteSnap = await getDoc(doc(db, "invites", code));

  if (!inviteSnap.exists()) {
    throw new GuildError("That invite code is not valid. Check it and try again.");
  }

  const guildId = inviteSnap.data().guildId as string | undefined;
  if (!guildId) {
    throw new GuildError("That invite code is not valid. Check it and try again.");
  }

  const memberRef = doc(db, "guilds", guildId, "members", user.uid);
  const joinRef = doc(db, "guilds", guildId, "joins", user.uid);
  const mirrorRef = doc(db, "users", user.uid, "guilds", guildId);

  const displayName = displayNameFor(user);
  let alreadyMember = false;

  try {
    await runTransaction(db, async (transaction) => {
      const existing = await transaction.get(memberRef);
      if (existing.exists()) {
        alreadyMember = true;
        return;
      }

      transaction.set(joinRef, {
        code,
        guildId,
        createdAt: serverTimestamp(),
      });

      transaction.set(memberRef, {
        role: "member",
        displayName,
        photoURL: user.photoURL ?? null,
        joinedAt: serverTimestamp(),
      });

      transaction.set(mirrorRef, {
        guildId,
        joinedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    throw new GuildError(
      error instanceof Error
        ? error.message
        : "Could not join that guild. Please try again.",
    );
  }

  return { guildId, alreadyMember };
}

export async function rotateInviteCode(guildId: string, userId: string) {
  const guildRef = doc(db, "guilds", guildId);
  const nextCode = generateInviteCode();
  const nextInviteRef = doc(db, "invites", nextCode);

  await runTransaction(db, async (transaction) => {
    const guildSnap = await transaction.get(guildRef);
    if (!guildSnap.exists()) {
      throw new GuildError("That guild no longer exists.");
    }

    const previousCode = guildSnap.data().inviteCode as string | undefined;

    transaction.update(guildRef, {
      inviteCode: nextCode,
      updatedAt: serverTimestamp(),
    });

    transaction.set(nextInviteRef, {
      guildId,
      createdBy: userId,
      createdAt: serverTimestamp(),
    });

    if (previousCode && previousCode !== nextCode) {
      transaction.delete(doc(db, "invites", previousCode));
    }
  });

  return nextCode;
}

export async function updateGuild(
  guildId: string,
  input: {
    name: string;
    description?: string;
    noticeCooldownSeconds: number;
  },
) {
  await updateDoc(doc(db, "guilds", guildId), {
    name: input.name.trim(),
    description: input.description?.trim() || null,
    noticeCooldownSeconds: input.noticeCooldownSeconds,
    updatedAt: serverTimestamp(),
  });
}

export async function setMemberRole(
  guildId: string,
  userId: string,
  role: Exclude<GuildRole, "owner">,
) {
  await updateDoc(doc(db, "guilds", guildId, "members", userId), { role });
}

export async function removeMember(guildId: string, userId: string) {
  const batch = writeBatch(db);
  batch.delete(doc(db, "guilds", guildId, "members", userId));
  batch.delete(doc(db, "users", userId, "guilds", guildId));
  await batch.commit();
}

export async function leaveGuild(guildId: string, userId: string) {
  await removeMember(guildId, userId);
}
