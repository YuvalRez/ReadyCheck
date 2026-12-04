import type { User } from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";

import { db } from "@/lib/firebase/client";
import { loadUserProfile } from "@/lib/firebase/users";
import {
  requestNotificationCleanup,
  requestPush,
} from "@/lib/notifications/api";
import type { CreateLobbyValues } from "@/lib/validation/lobby";
import {
  NUDGE_COOLDOWN_SECONDS,
  lobbyFromData,
  type LobbyEventType,
  type LobbyPlayer,
} from "./types";

export class LobbyError extends Error {}

type RawPlayer = {
  displayName: string;
  photoURL: string | null;
  joinedAt: Timestamp | null;
};

function rawPlayers(value: unknown): Record<string, RawPlayer> {
  return (value ?? {}) as Record<string, RawPlayer>;
}

function isPermissionDenied(error: unknown) {
  return (
    error !== null &&
    typeof error === "object" &&
    "code" in error &&
    String((error as { code: unknown }).code).includes("permission-denied")
  );
}

function toLobbyError(error: unknown, fallback: string) {
  if (error instanceof LobbyError) return error;

  if (isPermissionDenied(error)) {
    return new LobbyError(
      "Firestore denied that action. If this keeps happening, republish firestore.rules.",
    );
  }

  return new LobbyError(
    error instanceof Error && error.message
      ? error.message
      : fallback,
  );
}

function oldestEntry(players: Record<string, RawPlayer>) {
  const entries = Object.entries(players);
  if (entries.length === 0) return null;

  return entries.reduce((oldest, current) => {
    const oldestTime =
      oldest[1].joinedAt?.toMillis() ?? Number.MAX_SAFE_INTEGER;
    const currentTime =
      current[1].joinedAt?.toMillis() ?? Number.MAX_SAFE_INTEGER;

    return currentTime < oldestTime ? current : oldest;
  });
}

function eventData(
  type: LobbyEventType,
  actorId: string,
  actorName: string,
  targetId: string | null = null,
  targetName: string | null = null,
  detail: string | null = null,
) {
  return {
    type,
    actorId,
    actorName,
    targetId,
    targetName,
    detail,
    createdAt: serverTimestamp(),
  };
}

export async function createGuildGame(
  user: User,
  guildId: string,
  name: string,
) {
  const trimmed = name.trim();

  try {
    const ref = await addDoc(collection(db, "guilds", guildId, "games"), {
      name: trimmed,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
    });

    return { id: ref.id, name: trimmed };
  } catch (error) {
    throw toLobbyError(error, "Could not save that game.");
  }
}

export async function deleteGuildGame(guildId: string, gameId: string) {
  try {
    await deleteDoc(doc(db, "guilds", guildId, "games", gameId));
  } catch (error) {
    throw toLobbyError(error, "Could not remove that game.");
  }
}

export async function createLobby(
  user: User,
  guildId: string,
  values: CreateLobbyValues,
) {
  const lobbyRef = doc(collection(db, "guilds", guildId, "lobbies"));
  const eventRef = doc(
    collection(db, "guilds", guildId, "lobbies", lobbyRef.id, "events"),
  );
  const profile = await loadUserProfile(user);
  const actorName = profile.displayName;

  try {
    await runTransaction(db, async (transaction) => {
      let serverName: string | null = null;
      let serverInviteUrl: string | null = null;

      if (values.serverId) {
        const serverSnap = await transaction.get(
          doc(db, "guilds", guildId, "servers", values.serverId),
        );

        if (!serverSnap.exists()) {
          throw new LobbyError(
            "That Discord server is no longer listed. Pick another one.",
          );
        }

        const server = serverSnap.data();

        if (server.status !== "live") {
          throw new LobbyError(
            "That Discord invite has expired. Pick another server or ask an admin to refresh it.",
          );
        }

        serverName = (server.name as string | undefined) ?? "Discord server";
        serverInviteUrl = (server.inviteUrl as string | undefined) ?? null;

        if (!serverInviteUrl) {
          throw new LobbyError("That Discord server has no usable invite link.");
        }
      }

      const host: RawPlayer = {
        displayName: actorName,
        photoURL: profile.photoURL,
        joinedAt: serverTimestamp() as unknown as Timestamp,
      };

      transaction.set(lobbyRef, {
        hostId: user.uid,
        gameId: values.gameId,
        gameName: values.gameName,
        mode: values.mode,
        note: values.note || null,
        slotCount: values.slotCount,
        serverId: values.serverId,
        serverName,
        serverInviteUrl,
        startsAt: values.startsAt ? Timestamp.fromDate(new Date(values.startsAt)) : null,
        status: "open",
        confirmed: { [user.uid]: host },
        waiting: {},
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        closedAt: null,
      });

      transaction.set(
        eventRef,
        eventData("joined", user.uid, actorName, user.uid, actorName),
      );
    });
  } catch (error) {
    throw toLobbyError(error, "Could not open the lobby. Please try again.");
  }

  // Best-effort: everyone else in the guild gets an inbox entry and a push.
  // The lobby already exists, so a failed announcement must not fail creation.
  try {
    await requestPush({
      guildId,
      lobbyId: lobbyRef.id,
      type: "lobby",
    });
  } catch (error) {
    console.warn("Lobby opened, but the guild announcement failed", error);
  }

  return lobbyRef.id;
}

export async function setLobbyStartTime(
  guildId: string,
  lobbyId: string,
  startsAt: Date | null,
) {
  try {
    await updateDoc(doc(db, "guilds", guildId, "lobbies", lobbyId), {
      startsAt: startsAt ? Timestamp.fromDate(startsAt) : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    throw toLobbyError(error, "Could not save the start time.");
  }
}

export async function joinLobby(
  user: User,
  guildId: string,
  lobbyId: string,
) {
  const lobbyRef = doc(db, "guilds", guildId, "lobbies", lobbyId);
  const eventRef = doc(
    collection(db, "guilds", guildId, "lobbies", lobbyId, "events"),
  );
  const profile = await loadUserProfile(user);
  const actorName = profile.displayName;

  try {
    return await runTransaction(db, async (transaction) => {
      const lobbySnap = await transaction.get(lobbyRef);

      if (!lobbySnap.exists()) {
        throw new LobbyError("That lobby no longer exists.");
      }

      const data = lobbySnap.data();
      const confirmed = rawPlayers(data.confirmed);
      const waiting = rawPlayers(data.waiting);

      if (data.status !== "open") {
        throw new LobbyError("This lobby is already closed.");
      }

      if (confirmed[user.uid]) return { state: "confirmed" as const };
      if (waiting[user.uid]) return { state: "waiting" as const };

      const slotCount = (data.slotCount as number) ?? 0;
      const full = Object.keys(confirmed).length >= slotCount;
      const entry: RawPlayer = {
        displayName: actorName,
        photoURL: profile.photoURL,
        joinedAt: serverTimestamp() as unknown as Timestamp,
      };

      if (full) {
        transaction.update(lobbyRef, {
          waiting: { ...waiting, [user.uid]: entry },
          updatedAt: serverTimestamp(),
        });
      } else {
        transaction.update(lobbyRef, {
          confirmed: { ...confirmed, [user.uid]: entry },
          updatedAt: serverTimestamp(),
        });
      }

      transaction.set(
        eventRef,
        eventData(
          "joined",
          user.uid,
          actorName,
          user.uid,
          actorName,
          full ? "waitlist" : null,
        ),
      );

      return { state: full ? ("waiting" as const) : ("confirmed" as const) };
    });
  } catch (error) {
    throw toLobbyError(error, "Could not join that lobby.");
  }
}

export async function leaveLobby(
  user: User,
  guildId: string,
  lobbyId: string,
) {
  const lobbyRef = doc(db, "guilds", guildId, "lobbies", lobbyId);
  const events = collection(db, "guilds", guildId, "lobbies", lobbyId, "events");
  const actorName = (await loadUserProfile(user)).displayName;

  try {
    const result = await runTransaction(db, async (transaction) => {
      const lobbySnap = await transaction.get(lobbyRef);

      if (!lobbySnap.exists()) return { left: false };

      const data = lobbySnap.data();
      const confirmed = rawPlayers(data.confirmed);
      const waiting = rawPlayers(data.waiting);

      if (data.status !== "open") return { left: false };

      const inConfirmed = Boolean(confirmed[user.uid]);
      const inWaiting = Boolean(waiting[user.uid]);

      if (!inConfirmed && !inWaiting) return { left: false };

      const leavingName =
        confirmed[user.uid]?.displayName ??
        waiting[user.uid]?.displayName ??
        actorName;

      if (inWaiting) {
        delete waiting[user.uid];

        transaction.set(
          doc(events),
          eventData("left", user.uid, leavingName, user.uid, leavingName),
        );
        transaction.update(lobbyRef, {
          waiting,
          updatedAt: serverTimestamp(),
        });

        return { left: true, deleted: false };
      }

      delete confirmed[user.uid];

      // The last confirmed player leaving ends the lobby. Delete it instead of
      // keeping an empty husk around.
      if (Object.keys(confirmed).length === 0) {
        transaction.delete(lobbyRef);
        return { left: true, deleted: true };
      }

      transaction.set(
        doc(events),
        eventData("left", user.uid, leavingName, user.uid, leavingName),
      );

      const wasHost = data.hostId === user.uid;
      let nextHostId = (data.hostId as string | null) ?? null;

      if (wasHost) {
        nextHostId = oldestEntry(confirmed)?.[0] ?? null;
      }

      let promoted: [string, RawPlayer] | null = null;

      if (Object.keys(waiting).length > 0) {
        promoted = oldestEntry(waiting);

        if (promoted) {
          delete waiting[promoted[0]];
          confirmed[promoted[0]] = promoted[1];

          transaction.set(
            doc(events),
            eventData(
              "promoted",
              user.uid,
              leavingName,
              promoted[0],
              promoted[1].displayName,
            ),
          );
        }
      }

      if (wasHost && nextHostId) {
        const nextHost = confirmed[nextHostId] ?? null;

        transaction.set(
          doc(events),
          eventData(
            "hostChanged",
            user.uid,
            leavingName,
            nextHostId,
            nextHost?.displayName ?? null,
          ),
        );
      }

      transaction.update(lobbyRef, {
        confirmed,
        waiting,
        hostId: nextHostId,
        updatedAt: serverTimestamp(),
      });

      return { left: true, deleted: false };
    });

    if ("deleted" in result && result.deleted) {
      await cleanupLobbyNotifications(guildId, lobbyId);
    }

    return result;
  } catch (error) {
    throw toLobbyError(error, "Could not leave that lobby.");
  }
}

type RemovalActor = {
  id: string;
  displayName: string;
};

async function openLobbiesWithPlayer(guildId: string, playerId: string) {
  const snapshot = await getDocs(
    query(
      collection(db, "guilds", guildId, "lobbies"),
      where("status", "==", "open"),
    ),
  );

  return snapshot.docs.filter((entry) => {
    const data = entry.data();

    return Boolean(
      rawPlayers(data.confirmed)[playerId] || rawPlayers(data.waiting)[playerId],
    );
  });
}

/**
 * Removes one player from one open lobby, promoting the oldest waitlisted
 * player and handing over the host role when needed. Guild roster cleanup
 * shares this path so a removed member can never stay stuck as a ghost player.
 */
async function removePlayerFromLobby(
  guildId: string,
  lobbyId: string,
  playerId: string,
  fallbackName: string,
  actor: RemovalActor,
  type: "left" | "removed",
) {
  const lobbyRef = doc(db, "guilds", guildId, "lobbies", lobbyId);
  const events = collection(db, "guilds", guildId, "lobbies", lobbyId, "events");
  const eventRef = doc(events);
  let deleted = false;

  await runTransaction(db, async (transaction) => {
    deleted = false;

    const lobbySnap = await transaction.get(lobbyRef);

    if (!lobbySnap.exists()) return;

    const data = lobbySnap.data();
    if (data.status !== "open") return;

    const confirmed = rawPlayers(data.confirmed);
    const waiting = rawPlayers(data.waiting);
    const inConfirmed = Boolean(confirmed[playerId]);
    const inWaiting = Boolean(waiting[playerId]);

    if (!inConfirmed && !inWaiting) return;

    const playerName =
      confirmed[playerId]?.displayName ??
      waiting[playerId]?.displayName ??
      fallbackName;

    if (inWaiting) {
      delete waiting[playerId];

      transaction.set(
        eventRef,
        eventData(type, actor.id, actor.displayName, playerId, playerName),
      );
      transaction.update(lobbyRef, {
        waiting,
        updatedAt: serverTimestamp(),
      });
      return;
    }

    delete confirmed[playerId];

    // The last confirmed player leaving ends the lobby, matching leaveLobby.
    if (Object.keys(confirmed).length === 0) {
      transaction.delete(lobbyRef);
      deleted = true;
      return;
    }

    const previousHostId = (data.hostId as string | null) ?? null;
    let nextHostId = previousHostId;

    if (nextHostId === playerId) {
      nextHostId = oldestEntry(confirmed)?.[0] ?? null;
    }

    const promoted =
      Object.keys(waiting).length > 0 ? oldestEntry(waiting) : null;

    if (promoted) {
      delete waiting[promoted[0]];
      confirmed[promoted[0]] = promoted[1];

      transaction.set(
        doc(events),
        eventData(
          "promoted",
          actor.id,
          actor.displayName,
          promoted[0],
          promoted[1].displayName,
        ),
      );
    }

    transaction.set(
      eventRef,
      eventData(type, actor.id, actor.displayName, playerId, playerName),
    );

    if (nextHostId && nextHostId !== previousHostId) {
      transaction.set(
        doc(events),
        eventData(
          "hostChanged",
          actor.id,
          actor.displayName,
          nextHostId,
          confirmed[nextHostId]?.displayName ?? null,
        ),
      );
    }

    transaction.update(lobbyRef, {
      confirmed,
      waiting,
      hostId: nextHostId,
      updatedAt: serverTimestamp(),
    });
  });

  if (deleted) {
    await cleanupLobbyNotifications(guildId, lobbyId);
  }
}

/**
 * Clean up every open lobby before a member's guild membership is deleted, so
 * they cannot leave ghosts behind in rosters they can no longer read.
 */
export async function leaveGuildLobbies(user: User, guildId: string) {
  const actor: RemovalActor = {
    id: user.uid,
    displayName: (await loadUserProfile(user)).displayName,
  };

  try {
    const lobbies = await openLobbiesWithPlayer(guildId, user.uid);

    for (const lobby of lobbies) {
      await removePlayerFromLobby(
        guildId,
        lobby.id,
        user.uid,
        actor.displayName,
        actor,
        "left",
      );
    }
  } catch (error) {
    throw toLobbyError(
      error,
      "Could not update your lobbies before leaving the guild.",
    );
  }
}

/**
 * Remove a kicked member from every open lobby. Guild rules let owners and
 * admins update a roster for exactly one removed player.
 */
export async function removeGuildMemberFromLobbies(
  actorUser: User,
  guildId: string,
  member: { id: string; displayName: string },
) {
  const actor: RemovalActor = {
    id: actorUser.uid,
    displayName: (await loadUserProfile(actorUser)).displayName,
  };

  try {
    const lobbies = await openLobbiesWithPlayer(guildId, member.id);

    for (const lobby of lobbies) {
      await removePlayerFromLobby(
        guildId,
        lobby.id,
        member.id,
        member.displayName,
        actor,
        "removed",
      );
    }
  } catch (error) {
    throw toLobbyError(
      error,
      "Could not remove that member from their lobbies.",
    );
  }
}

/**
 * Closed lobbies have no useful destination for their inbox entries, so the
 * server removes every notification that points at them. Cleanup is
 * best-effort: the lobby is already gone and the inbox has its own delete
 * control if this call fails.
 */
async function cleanupLobbyNotifications(guildId: string, lobbyId: string) {
  try {
    await requestNotificationCleanup(guildId, lobbyId);
  } catch (error) {
    console.warn("Could not remove notifications for the closed lobby", error);
  }
}

export async function closeLobby(guildId: string, lobbyId: string) {
  try {
    // Closed lobbies are removed outright. Subcollection documents are left
    // behind by Firestore, but they are unreachable once the lobby is gone.
    await deleteDoc(doc(db, "guilds", guildId, "lobbies", lobbyId));
  } catch (error) {
    if (isPermissionDenied(error)) {
      throw new LobbyError("Only the host or a guild admin can close this lobby.");
    }

    throw toLobbyError(error, "Could not close that lobby.");
  }

  await cleanupLobbyNotifications(guildId, lobbyId);
}

/**
 * Records the nudge, then asks the server to write the target's inbox entry and
 * send the push. Returns whether that delivery step succeeded; a failure never
 * rolls back the nudge or its activity event.
 */
export async function nudgePlayer(
  user: User,
  guildId: string,
  lobbyId: string,
  target: LobbyPlayer,
): Promise<boolean> {
  const lobbyRef = doc(db, "guilds", guildId, "lobbies", lobbyId);
  const nudgeRef = doc(
    db,
    "guilds",
    guildId,
    "lobbies",
    lobbyId,
    "nudges",
    target.id,
  );
  const eventRef = doc(
    collection(db, "guilds", guildId, "lobbies", lobbyId, "events"),
  );
  const actorName = (await loadUserProfile(user)).displayName;

  try {
    await runTransaction(db, async (transaction) => {
      const lobbySnap = await transaction.get(lobbyRef);

      if (!lobbySnap.exists()) {
        throw new LobbyError("That lobby no longer exists.");
      }

      const lobby = lobbyFromData(lobbySnap.id, lobbySnap.data());

      if (lobby.status !== "open") {
        throw new LobbyError("This lobby is already closed.");
      }

      if (!lobby.confirmed[target.id]) {
        throw new LobbyError("That player is not in the confirmed roster.");
      }

      const nudgeSnap = await transaction.get(nudgeRef);

      if (nudgeSnap.exists()) {
        const at = nudgeSnap.data().at as Timestamp | null;
        const remaining = at
          ? at.toMillis() + NUDGE_COOLDOWN_SECONDS * 1000 - Date.now()
          : 0;

        if (remaining > 0) {
          throw new LobbyError(
            `Wait ${Math.ceil(remaining / 1000)}s before nudging ${target.displayName} again.`,
          );
        }
      }

      transaction.set(nudgeRef, {
        by: user.uid,
        at: serverTimestamp(),
      });

      transaction.set(
        eventRef,
        eventData("nudged", user.uid, actorName, target.id, target.displayName),
      );
    });
  } catch (error) {
    if (isPermissionDenied(error)) {
      throw new LobbyError(
        "Only the host or a guild admin can nudge, and each player can be nudged once every 2 minutes.",
      );
    }

    throw toLobbyError(error, "Could not nudge that player.");
  }

  // The nudge is already recorded; a push failure must not undo it.
  try {
    await requestPush({
      guildId,
      lobbyId,
      type: "nudge",
      targetId: target.id,
    });

    return true;
  } catch (pushError) {
    console.warn("Could not send the nudge push", pushError);
    return false;
  }
}

/**
 * Records the room notice, then asks the server to write inbox entries for the
 * guild members and send the push. Returns whether that delivery step
 * succeeded; a failure never rolls back the notice or its activity event.
 */
export async function notifyRoom(
  user: User,
  guildId: string,
  lobbyId: string,
): Promise<boolean> {
  const lobbyRef = doc(db, "guilds", guildId, "lobbies", lobbyId);
  const guildRef = doc(db, "guilds", guildId);
  const noticeRef = doc(
    db,
    "guilds",
    guildId,
    "lobbies",
    lobbyId,
    "notices",
    "latest",
  );
  const eventRef = doc(
    collection(db, "guilds", guildId, "lobbies", lobbyId, "events"),
  );
  const actorName = (await loadUserProfile(user)).displayName;

  try {
    await runTransaction(db, async (transaction) => {
      const lobbySnap = await transaction.get(lobbyRef);
      const guildSnap = await transaction.get(guildRef);
      const noticeSnap = await transaction.get(noticeRef);

      if (!lobbySnap.exists()) {
        throw new LobbyError("That lobby no longer exists.");
      }

      const lobby = lobbyFromData(lobbySnap.id, lobbySnap.data());

      if (lobby.status !== "open") {
        throw new LobbyError("This lobby is already closed.");
      }

      const cooldownSeconds =
        (guildSnap.data()?.noticeCooldownSeconds as number | undefined) ?? 120;
      const lastNotifiedAt = noticeSnap.data()?.at as Timestamp | null;
      const remaining = lastNotifiedAt
        ? lastNotifiedAt.toMillis() + cooldownSeconds * 1000 - Date.now()
        : 0;

      if (remaining > 0) {
        throw new LobbyError(
          `Wait ${Math.ceil(remaining / 1000)}s before notifying the room again.`,
        );
      }

      transaction.set(noticeRef, {
        by: user.uid,
        at: serverTimestamp(),
      });

      transaction.set(
        eventRef,
        eventData("notified", user.uid, actorName),
      );
    });
  } catch (error) {
    if (isPermissionDenied(error)) {
      throw new LobbyError(
        "Only the host or a guild admin can notify the room, and only after the cooldown.",
      );
    }

    throw toLobbyError(error, "Could not notify the room.");
  }

  // The notice and activity event are already recorded; a push failure must
  // not undo them.
  try {
    await requestPush({
      guildId,
      lobbyId,
      type: "notice",
    });

    return true;
  } catch (pushError) {
    console.warn("Could not send the room notice push", pushError);
    return false;
  }
}
