"use client";

import { useEffect, useMemo, useState } from "react";
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  type DocumentData,
  type DocumentSnapshot,
} from "firebase/firestore";

import { db } from "@/lib/firebase/client";
import type {
  Guild,
  GuildMember,
  GuildRole,
  GuildServer,
  GuildServerStatus,
} from "./types";

function toGuild(snapshot: DocumentSnapshot<DocumentData>): Guild {
  const data = snapshot.data() ?? {};

  return {
    id: snapshot.id,
    name: (data.name as string) ?? "Untitled guild",
    description: (data.description as string | null) ?? null,
    ownerId: data.ownerId as string,
    inviteCode: (data.inviteCode as string) ?? "",
    nudgeCooldownSeconds: (data.nudgeCooldownSeconds as number) ?? 120,
    noticeCooldownSeconds: (data.noticeCooldownSeconds as number) ?? 120,
    createdAt: data.createdAt ?? null,
    updatedAt: data.updatedAt ?? null,
  };
}

function toMember(snapshot: DocumentSnapshot<DocumentData>): GuildMember {
  const data = snapshot.data() ?? {};

  return {
    id: snapshot.id,
    role: (data.role as GuildRole) ?? "member",
    displayName: (data.displayName as string) ?? "Player",
    photoURL: (data.photoURL as string | null) ?? null,
    joinedAt: data.joinedAt ?? null,
  };
}

function toServer(snapshot: DocumentSnapshot<DocumentData>): GuildServer {
  const data = snapshot.data() ?? {};

  return {
    id: snapshot.id,
    discordGuildId: (data.discordGuildId as string) ?? snapshot.id,
    code: (data.code as string) ?? "",
    inviteUrl: (data.inviteUrl as string) ?? "",
    name: (data.name as string) ?? "Discord server",
    iconUrl: (data.iconUrl as string | null) ?? null,
    status: (data.status as GuildServerStatus) ?? "live",
    addedBy: (data.addedBy as string) ?? "",
    createdAt: data.createdAt ?? null,
    lastCheckedAt: data.lastCheckedAt ?? null,
  };
}

export function useUserGuilds(userId: string | undefined) {
  const [ids, setIds] = useState<string[] | null>(null);
  const [guilds, setGuilds] = useState<Record<string, Guild | null>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;

    const unsubscribe = onSnapshot(
      collection(db, "users", userId, "guilds"),
      (snapshot) => {
        setIds(snapshot.docs.map((entry) => entry.id));
      },
      (snapshotError) => {
        console.error("Could not load your guilds", snapshotError);
        setError("Could not load your guilds.");
        setIds([]);
      },
    );

    return unsubscribe;
  }, [userId]);

  const idKey = ids?.join("|") ?? "";

  useEffect(() => {
    if (!userId || !ids) return;

    const unsubscribes = ids.map((guildId) =>
      onSnapshot(
        doc(db, "guilds", guildId),
        (snapshot) => {
          setGuilds((current) => ({
            ...current,
            [guildId]: snapshot.exists() ? toGuild(snapshot) : null,
          }));
        },
        (snapshotError) => {
          console.error(`Could not load guild ${guildId}`, snapshotError);
          setGuilds((current) => ({ ...current, [guildId]: null }));
        },
      ),
    );

    return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- idKey captures ids
  }, [idKey]);

  const list = useMemo(() => {
    if (!ids) return [];

    return ids
      .map((guildId) => guilds[guildId])
      .filter((guild): guild is Guild => Boolean(guild))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [ids, guilds]);

  return { guilds: list, loading: Boolean(userId) && ids === null, error };
}

export function useGuild(guildId: string) {
  const [guild, setGuild] = useState<Guild | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      doc(db, "guilds", guildId),
      (snapshot) => {
        setGuild(snapshot.exists() ? toGuild(snapshot) : null);
        setLoading(false);
        setError(null);
      },
      (snapshotError) => {
        console.error(`Could not load guild ${guildId}`, snapshotError);
        setGuild(null);
        setLoading(false);
        setError(
          snapshotError.code === "permission-denied"
            ? "You are not a member of this guild."
            : "Could not load this guild.",
        );
      },
    );

    return unsubscribe;
  }, [guildId]);

  return { guild, loading, error };
}

export function useGuildMembers(guildId: string) {
  const [members, setMembers] = useState<GuildMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const membersQuery = query(
      collection(db, "guilds", guildId, "members"),
      orderBy("joinedAt", "asc"),
    );

    const unsubscribe = onSnapshot(
      membersQuery,
      (snapshot) => {
        setMembers(snapshot.docs.map(toMember));
        setLoading(false);
        setError(null);
      },
      (snapshotError) => {
        console.error(`Could not load members of ${guildId}`, snapshotError);
        setLoading(false);
        setError("Could not load the member list.");
      },
    );

    return unsubscribe;
  }, [guildId]);

  return { members, loading, error };
}

export function useGuildServers(guildId: string) {
  const [servers, setServers] = useState<GuildServer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // No orderBy here: a freshly added document with a pending serverTimestamp
    // is not returned by ordered queries until it commits, which makes the
    // list flicker. Sorting client-side keeps newly added servers visible.
    const unsubscribe = onSnapshot(
      collection(db, "guilds", guildId, "servers"),
      (snapshot) => {
        const list = snapshot.docs
          .map(toServer)
          .sort((a, b) => {
            const aTime = a.createdAt?.toMillis() ?? Number.MAX_SAFE_INTEGER;
            const bTime = b.createdAt?.toMillis() ?? Number.MAX_SAFE_INTEGER;

            return aTime === bTime
              ? a.name.localeCompare(b.name)
              : aTime - bTime;
          });

        setServers(list);
        setLoading(false);
        setError(null);
      },
      (snapshotError) => {
        console.error(`Could not load servers of ${guildId}`, snapshotError);
        setLoading(false);
        setError("Could not load the Discord servers.");
      },
    );

    return unsubscribe;
  }, [guildId]);

  return { servers, loading, error };
}
