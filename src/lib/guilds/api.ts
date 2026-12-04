import type { User } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  serverTimestamp,
  updateDoc,
  writeBatch,
  type CollectionReference,
  type DocumentReference,
} from "firebase/firestore";

import { db } from "@/lib/firebase/client";
import { loadUserProfile } from "@/lib/firebase/users";
import {
  leaveGuildLobbies,
  removeGuildMemberFromLobbies,
} from "@/lib/lobbies/api";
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

  const profile = await loadUserProfile(user);
  const displayName = profile.displayName;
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
        photoURL: profile.photoURL,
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

  const profile = await loadUserProfile(user);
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
        displayName: profile.displayName,
        photoURL: profile.photoURL,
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

export async function removeMember(
  actor: User,
  guildId: string,
  member: { id: string; displayName: string },
) {
  try {
    // Clean the rosters first: once the membership is gone the removed member
    // can no longer read or fix the lobbies they were in.
    await removeGuildMemberFromLobbies(actor, guildId, member);
  } catch (error) {
    throw new GuildError(
      error instanceof Error && error.message
        ? error.message
        : "Could not remove that member from their lobbies.",
    );
  }

  await deleteMembership(guildId, member.id);
}

export async function leaveGuild(user: User, guildId: string) {
  try {
    // The membership document is still required by the lobby rules, so the
    // cleanup has to run before it is deleted.
    await leaveGuildLobbies(user, guildId);
  } catch (error) {
    throw new GuildError(
      error instanceof Error && error.message
        ? error.message
        : "Could not update your lobbies before leaving the guild.",
    );
  }

  await deleteMembership(guildId, user.uid);
}

async function deleteMembership(guildId: string, userId: string) {
  const batch = writeBatch(db);
  batch.delete(doc(db, "guilds", guildId, "members", userId));
  batch.delete(doc(db, "users", userId, "guilds", guildId));
  await batch.commit();
}

const DELETE_BATCH_SIZE = 450;

async function deleteRefs(refs: DocumentReference[]) {
  for (let start = 0; start < refs.length; start += DELETE_BATCH_SIZE) {
    const batch = writeBatch(db);
    for (const ref of refs.slice(start, start + DELETE_BATCH_SIZE)) {
      batch.delete(ref);
    }
    await batch.commit();
  }
}

async function deleteCollection(ref: CollectionReference) {
  const snapshot = await getDocs(ref);
  await deleteRefs(snapshot.docs.map((entry) => entry.ref));
}

// Firestore does not cascade a document delete into its subcollections. The
// client cleans the known guild tree first, then removes the guild document.
// Owner permissions are still in effect until the guild disappears, so the
// owner's own membership is removed last.
export async function deleteGuild(user: User, guildId: string) {
  const guildRef = doc(db, "guilds", guildId);
  const guildSnap = await getDoc(guildRef);

  if (!guildSnap.exists()) {
    throw new GuildError("That guild no longer exists.");
  }

  const guild = guildSnap.data();
  const ownerId = guild.ownerId as string | undefined;

  if (!ownerId || ownerId !== user.uid) {
    throw new GuildError("Only the guild owner can delete this guild.");
  }

  const members = await getDocs(collection(db, "guilds", guildId, "members"));
  const memberIds = members.docs.map((member) => member.id);

  // Drop the guild from every member's personal list while they still count
  // as members for the rules.
  await deleteRefs(
    memberIds.map((memberId) =>
      doc(db, "users", memberId, "guilds", guildId),
    ),
  );

  const inviteCode = guild.inviteCode as string | undefined;
  if (inviteCode) {
    await deleteRefs([doc(db, "invites", inviteCode)]);
  }

  // Nested lobby documents go before the lobbies that contain them.
  const lobbies = await getDocs(collection(db, "guilds", guildId, "lobbies"));
  for (const lobby of lobbies.docs) {
    await Promise.all([
      deleteCollection(
        collection(db, "guilds", guildId, "lobbies", lobby.id, "events"),
      ),
      deleteCollection(
        collection(db, "guilds", guildId, "lobbies", lobby.id, "notices"),
      ),
      deleteCollection(
        collection(db, "guilds", guildId, "lobbies", lobby.id, "nudges"),
      ),
    ]);
  }
  await deleteRefs(lobbies.docs.map((lobby) => lobby.ref));

  await Promise.all([
    deleteCollection(collection(db, "guilds", guildId, "servers")),
    deleteCollection(collection(db, "guilds", guildId, "games")),
    deleteCollection(collection(db, "guilds", guildId, "joins")),
  ]);

  await deleteRefs(
    members.docs
      .filter((member) => member.id !== ownerId)
      .map((member) => member.ref),
  );

  await deleteRefs([guildRef]);

  // The owner can only remove this member document after the guild is gone.
  await deleteRefs([doc(db, "guilds", guildId, "members", ownerId)]);
}
