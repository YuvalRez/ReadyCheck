import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";

import { db } from "@/lib/firebase/client";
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

export async function removeGuildServer(guildId: string, serverId: string) {
  // Hard delete. Once lobbies exist, live lobbies pointing at this server must
  // have their link cleared and an event written before (or with) this delete.
  await deleteDoc(doc(db, "guilds", guildId, "servers", serverId));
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
