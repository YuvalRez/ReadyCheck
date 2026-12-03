import type { User } from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  runTransaction,
  serverTimestamp,
  type Timestamp,
} from "firebase/firestore";

import { db } from "@/lib/firebase/client";
import { displayNameFor } from "@/lib/firebase/users";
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
  const actorName = displayNameFor(user);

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
        photoURL: user.photoURL ?? null,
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

  return lobbyRef.id;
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
  const actorName = displayNameFor(user);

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
        photoURL: user.photoURL ?? null,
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
  const actorName = displayNameFor(user);

  try {
    return await runTransaction(db, async (transaction) => {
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

      transaction.set(
        doc(events),
        eventData("left", user.uid, leavingName, user.uid, leavingName),
      );

      if (inWaiting) {
        delete waiting[user.uid];

        transaction.update(lobbyRef, {
          waiting,
          updatedAt: serverTimestamp(),
        });

        return { left: true };
      }

      delete confirmed[user.uid];

      const wasHost = data.hostId === user.uid;
      const noConfirmedLeft = Object.keys(confirmed).length === 0;
      let nextHostId = (data.hostId as string | null) ?? null;
      let closed = false;

      if (wasHost) {
        if (noConfirmedLeft) {
          closed = true;
          nextHostId = null;
        } else {
          nextHostId = oldestEntry(confirmed)?.[0] ?? null;
        }
      }

      let promoted: [string, RawPlayer] | null = null;

      if (!closed && Object.keys(waiting).length > 0) {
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

      if (closed) {
        transaction.set(
          doc(events),
          eventData(
            "closed",
            user.uid,
            leavingName,
            null,
            null,
            "The host left and no confirmed players remained.",
          ),
        );
      }

      transaction.update(lobbyRef, {
        confirmed,
        waiting,
        hostId: nextHostId,
        status: closed ? "closed" : "open",
        closedAt: closed ? serverTimestamp() : ((data.closedAt as Timestamp | null) ?? null),
        updatedAt: serverTimestamp(),
      });

      return { left: true, closed };
    });
  } catch (error) {
    throw toLobbyError(error, "Could not leave that lobby.");
  }
}

export async function closeLobby(
  user: User,
  guildId: string,
  lobbyId: string,
) {
  const lobbyRef = doc(db, "guilds", guildId, "lobbies", lobbyId);
  const eventRef = doc(
    collection(db, "guilds", guildId, "lobbies", lobbyId, "events"),
  );
  const actorName = displayNameFor(user);

  try {
    await runTransaction(db, async (transaction) => {
      const lobbySnap = await transaction.get(lobbyRef);

      if (!lobbySnap.exists()) {
        throw new LobbyError("That lobby no longer exists.");
      }

      if (lobbySnap.data().status === "closed") return;

      transaction.update(lobbyRef, {
        status: "closed",
        closedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      transaction.set(
        eventRef,
        eventData("closed", user.uid, actorName),
      );
    });
  } catch (error) {
    if (isPermissionDenied(error)) {
      throw new LobbyError("Only the host or a guild admin can close this lobby.");
    }

    throw toLobbyError(error, "Could not close that lobby.");
  }
}

export async function nudgePlayer(
  user: User,
  guildId: string,
  lobbyId: string,
  target: LobbyPlayer,
) {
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
  const actorName = displayNameFor(user);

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
}
