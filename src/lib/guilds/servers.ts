import type { User } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";

import { db } from "@/lib/firebase/client";
import { loadUserProfile } from "@/lib/firebase/users";
import { DiscordInviteError, resolveDiscordInvite } from "./discord";
import type { GuildServer } from "./types";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Adds a Discord server to a guild. The document id is the Discord guild id,
 * so adding a fresh invite for a server that is already listed refreshes the
 * invite in place instead of creating a second entry.
 */
export async function addGuildServer(
  guildId: string,
  userId: string,
  inviteLink: string,
) {
  const invite = await resolveDiscordInvite(inviteLink);
  const serverRef = doc(
    db,
    "guilds",
    guildId,
    "servers",
    invite.discordGuildId,
  );

  const existing = await getDoc(serverRef);

  try {
    if (existing.exists()) {
      await updateDoc(serverRef, {
        code: invite.code,
        inviteUrl: invite.inviteUrl,
        name: invite.name,
        iconUrl: invite.iconUrl,
        status: "live",
        lastCheckedAt: serverTimestamp(),
      });
    } else {
      await setDoc(serverRef, {
        discordGuildId: invite.discordGuildId,
        code: invite.code,
        inviteUrl: invite.inviteUrl,
        name: invite.name,
        iconUrl: invite.iconUrl,
        status: "live",
        addedBy: userId,
        createdAt: serverTimestamp(),
        lastCheckedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code: unknown }).code)
        : "";

    throw new DiscordInviteError(
      "unreachable",
      code.includes("permission-denied")
        ? "Firestore denied the save. If you are an owner or admin, the deployed rules are probably out of date — republish firestore.rules."
        : "Could not save that server. Please try again.",
    );
  }

  return invite;
}

export async function removeGuildServer(
  user: User,
  guildId: string,
  serverId: string,
) {
  const serverRef = doc(db, "guilds", guildId, "servers", serverId);
  const serverSnap = await getDoc(serverRef);
  const serverName = serverSnap.exists()
    ? ((serverSnap.data().name as string | undefined) ?? "Discord server")
    : "Discord server";

  // Any lobby that referenced this server loses its link. The delete, the
  // lobby updates, and the activity events land in one atomic batch so a live
  // lobby can never point at a server that no longer exists.
  const linked = await getDocs(
    query(
      collection(db, "guilds", guildId, "lobbies"),
      where("serverId", "==", serverId),
    ),
  );

  const batch = writeBatch(db);
  const actorName = (await loadUserProfile(user)).displayName;

  batch.delete(serverRef);

  for (const lobbySnap of linked.docs) {
    batch.update(lobbySnap.ref, {
      serverId: null,
      serverName: null,
      serverInviteUrl: null,
      updatedAt: serverTimestamp(),
    });

    batch.set(
      doc(
        collection(
          db,
          "guilds",
          guildId,
          "lobbies",
          lobbySnap.id,
          "events",
        ),
      ),
      {
        type: "serverRemoved",
        actorId: user.uid,
        actorName,
        targetId: null,
        targetName: null,
        detail: serverName,
        createdAt: serverTimestamp(),
      },
    );
  }

  await batch.commit();
}

export function isServerStale(server: GuildServer, now = Date.now()) {
  if (!server.lastCheckedAt) return true;
  return server.lastCheckedAt.toMillis() < now - WEEK_MS;
}

async function verifyServer(guildId: string, server: GuildServer) {
  try {
    const invite = await resolveDiscordInvite(server.code);

    await updateDoc(doc(db, "guilds", guildId, "servers", server.id), {
      name: invite.name,
      iconUrl: invite.iconUrl,
      status: "live",
      lastCheckedAt: serverTimestamp(),
    });

    return { serverId: server.id, status: "live" as const };
  } catch (error) {
    // Only a definitive "unknown invite" marks the link invalid; rate limits
    // and network failures leave the current status alone.
    if (error instanceof DiscordInviteError && error.kind === "invalid") {
      await updateDoc(doc(db, "guilds", guildId, "servers", server.id), {
        status: "invalid",
        lastCheckedAt: serverTimestamp(),
      });

      return { serverId: server.id, status: "invalid" as const };
    }

    return { serverId: server.id, status: server.status };
  }
}

/**
 * Re-checks every given server against Discord. The weekly sweep calls this
 * with stale live entries; the "Check links" action passes everything.
 */
export async function revalidateGuildServers(
  guildId: string,
  servers: GuildServer[],
) {
  const results = await Promise.allSettled(
    servers.map((server) => verifyServer(guildId, server)),
  );

  return results.flatMap((result) =>
    result.status === "fulfilled" ? [result.value] : [],
  );
}
