"use client";

import { useEffect, useState } from "react";
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  type DocumentData,
  type DocumentSnapshot,
  type Timestamp,
} from "firebase/firestore";

import { db } from "@/lib/firebase/client";
import {
  lobbyFromData,
  type GuildGame,
  type Lobby,
  type LobbyEvent,
  type LobbyEventType,
  type LobbyNudge,
  type LobbyRoomNotice,
} from "./types";

function toEvent(snapshot: DocumentSnapshot<DocumentData>): LobbyEvent {
  const data = snapshot.data() ?? {};

  return {
    id: snapshot.id,
    type: (data.type as LobbyEventType) ?? "joined",
    actorId: (data.actorId as string) ?? "",
    actorName: (data.actorName as string) ?? "Player",
    targetId: (data.targetId as string | null) ?? null,
    targetName: (data.targetName as string | null) ?? null,
    detail: (data.detail as string | null) ?? null,
    createdAt: (data.createdAt as Timestamp | null) ?? null,
  };
}

function toGame(snapshot: DocumentSnapshot<DocumentData>): GuildGame {
  const data = snapshot.data() ?? {};

  return {
    id: snapshot.id,
    name: (data.name as string) ?? "Game",
    createdBy: (data.createdBy as string) ?? "",
    createdAt: (data.createdAt as Timestamp | null) ?? null,
  };
}

export function useGuildLobbies(guildId: string) {
  const [lobbies, setLobbies] = useState<Lobby[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // No orderBy: lobbies are sorted client-side so a freshly created doc with
    // a pending serverTimestamp is visible immediately.
    const unsubscribe = onSnapshot(
      collection(db, "guilds", guildId, "lobbies"),
      (snapshot) => {
        const list = snapshot.docs
          .map((entry) => lobbyFromData(entry.id, entry.data()))
          .sort((a, b) => {
            if (a.status !== b.status) return a.status === "open" ? -1 : 1;

            const aTime =
              (a.status === "closed" ? a.closedAt : a.createdAt)?.toMillis() ??
              0;
            const bTime =
              (b.status === "closed" ? b.closedAt : b.createdAt)?.toMillis() ??
              0;

            return bTime - aTime;
          });

        setLobbies(list);
        setLoading(false);
        setError(null);
      },
      (snapshotError) => {
        console.error(`Could not load lobbies of ${guildId}`, snapshotError);
        setLoading(false);
        setError("Could not load the lobbies.");
      },
    );

    return unsubscribe;
  }, [guildId]);

  return { lobbies, loading, error };
}

export function useGuildLobby(guildId: string, lobbyId: string) {
  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      doc(db, "guilds", guildId, "lobbies", lobbyId),
      (snapshot) => {
        setLobby(
          snapshot.exists() ? lobbyFromData(snapshot.id, snapshot.data()) : null,
        );
        setLoading(false);
        setError(null);
      },
      (snapshotError) => {
        console.error(`Could not load lobby ${lobbyId}`, snapshotError);
        setLobby(null);
        setLoading(false);
        setError("Could not load this lobby.");
      },
    );

    return unsubscribe;
  }, [guildId, lobbyId]);

  return { lobby, loading, error };
}

export function useLobbyEvents(guildId: string, lobbyId: string) {
  const [events, setEvents] = useState<LobbyEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const eventsQuery = query(
      collection(db, "guilds", guildId, "lobbies", lobbyId, "events"),
      orderBy("createdAt", "desc"),
      limit(60),
    );

    const unsubscribe = onSnapshot(
      eventsQuery,
      (snapshot) => {
        setEvents(snapshot.docs.map(toEvent));
        setLoading(false);
        setError(null);
      },
      (snapshotError) => {
        console.error(`Could not load events of ${lobbyId}`, snapshotError);
        setLoading(false);
        setError("Could not load the activity feed.");
      },
    );

    return unsubscribe;
  }, [guildId, lobbyId]);

  return { events, loading, error };
}

export function useLobbyNudges(guildId: string, lobbyId: string) {
  const [nudges, setNudges] = useState<Record<string, LobbyNudge>>({});

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, "guilds", guildId, "lobbies", lobbyId, "nudges"),
      (snapshot) => {
        const next: Record<string, LobbyNudge> = {};

        for (const entry of snapshot.docs) {
          const data = entry.data();
          next[entry.id] = {
            targetId: entry.id,
            by: (data.by as string) ?? "",
            at: (data.at as Timestamp | null) ?? null,
          };
        }

        setNudges(next);
      },
      (snapshotError) => {
        console.error(`Could not load nudges of ${lobbyId}`, snapshotError);
      },
    );

    return unsubscribe;
  }, [guildId, lobbyId]);

  return nudges;
}

export function useLobbyRoomNotice(guildId: string, lobbyId: string) {
  const [notice, setNotice] = useState<LobbyRoomNotice | null>(null);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      doc(db, "guilds", guildId, "lobbies", lobbyId, "notices", "latest"),
      (snapshot) => {
        if (!snapshot.exists()) {
          setNotice(null);
          return;
        }

        const data = snapshot.data();

        setNotice({
          by: (data.by as string) ?? "",
          at: (data.at as Timestamp | null) ?? null,
        });
      },
      (snapshotError) => {
        console.error(`Could not load room notice of ${lobbyId}`, snapshotError);
      },
    );

    return unsubscribe;
  }, [guildId, lobbyId]);

  return notice;
}

export function useGuildGames(guildId: string) {
  const [games, setGames] = useState<GuildGame[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, "guilds", guildId, "games"),
      (snapshot) => {
        setGames(
          snapshot.docs
            .map(toGame)
            .sort((a, b) => a.name.localeCompare(b.name)),
        );
        setLoading(false);
        setError(null);
      },
      (snapshotError) => {
        console.error(`Could not load games of ${guildId}`, snapshotError);
        setLoading(false);
        setError("Could not load this guild's games.");
      },
    );

    return unsubscribe;
  }, [guildId]);

  return { games, loading, error };
}
