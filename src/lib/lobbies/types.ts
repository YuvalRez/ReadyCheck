import type { Timestamp } from "firebase/firestore";

import { isGuildAdmin, type GuildRole } from "@/lib/guilds/types";

export const MIN_LOBBY_SLOTS = 2;
export const MAX_LOBBY_SLOTS = 10;
export const MAX_WAITING_PLAYERS = 50;
export const NUDGE_COOLDOWN_SECONDS = 120;

export type LobbyStatus = "open" | "closed";

export type LobbyPlayer = {
  id: string;
  displayName: string;
  photoURL: string | null;
  joinedAt: Timestamp | null;
};

export type Lobby = {
  id: string;
  hostId: string | null;
  gameId: string;
  gameName: string;
  mode: string;
  note: string | null;
  slotCount: number;
  serverId: string | null;
  serverName: string | null;
  serverInviteUrl: string | null;
  startsAt: Timestamp | null;
  status: LobbyStatus;
  confirmed: Record<string, LobbyPlayer>;
  waiting: Record<string, LobbyPlayer>;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
  closedAt: Timestamp | null;
};

export type LobbyEventType =
  | "joined"
  | "left"
  | "removed"
  | "promoted"
  | "hostChanged"
  | "closed"
  | "serverRemoved"
  | "nudged"
  | "notified";

export type LobbyEvent = {
  id: string;
  type: LobbyEventType;
  actorId: string;
  actorName: string;
  targetId: string | null;
  targetName: string | null;
  detail: string | null;
  createdAt: Timestamp | null;
};

export type LobbyNudge = {
  targetId: string;
  by: string;
  at: Timestamp | null;
};

export type LobbyRoomNotice = {
  by: string;
  at: Timestamp | null;
};

export type GuildGame = {
  id: string;
  name: string;
  createdBy: string;
  createdAt: Timestamp | null;
};

type RawPlayer = {
  displayName?: unknown;
  photoURL?: unknown;
  joinedAt?: Timestamp | null;
};

function toPlayers(value: unknown): Record<string, LobbyPlayer> {
  if (!value || typeof value !== "object") return {};

  const players: Record<string, LobbyPlayer> = {};

  for (const [id, raw] of Object.entries(value as Record<string, unknown>)) {
    const data = (raw ?? {}) as RawPlayer;
    players[id] = {
      id,
      displayName: (data.displayName as string) ?? "Player",
      photoURL: (data.photoURL as string | null) ?? null,
      joinedAt: data.joinedAt ?? null,
    };
  }

  return players;
}

export function lobbyFromData(
  id: string,
  data: Record<string, unknown> | undefined,
): Lobby {
  return {
    id,
    hostId: (data?.hostId as string | null) ?? null,
    gameId: (data?.gameId as string) ?? "",
    gameName: (data?.gameName as string) ?? "Game",
    mode: (data?.mode as string) ?? "",
    note: (data?.note as string | null) ?? null,
    slotCount: (data?.slotCount as number) ?? MIN_LOBBY_SLOTS,
    serverId: (data?.serverId as string | null) ?? null,
    serverName: (data?.serverName as string | null) ?? null,
    serverInviteUrl: (data?.serverInviteUrl as string | null) ?? null,
    startsAt: (data?.startsAt as Timestamp | null) ?? null,
    status: (data?.status as LobbyStatus) ?? "open",
    confirmed: toPlayers(data?.confirmed),
    waiting: toPlayers(data?.waiting),
    createdAt: (data?.createdAt as Timestamp | null) ?? null,
    updatedAt: (data?.updatedAt as Timestamp | null) ?? null,
    closedAt: (data?.closedAt as Timestamp | null) ?? null,
  };
}

export function playerList(
  players: Record<string, LobbyPlayer>,
): LobbyPlayer[] {
  return Object.values(players).sort((a, b) => {
    const aTime = a.joinedAt?.toMillis() ?? Number.MAX_SAFE_INTEGER;
    const bTime = b.joinedAt?.toMillis() ?? Number.MAX_SAFE_INTEGER;

    if (aTime !== bTime) return aTime - bTime;

    return a.displayName.localeCompare(b.displayName);
  });
}

export function lobbyConfirmed(lobby: Lobby) {
  return playerList(lobby.confirmed);
}

export function lobbyWaiting(lobby: Lobby) {
  return playerList(lobby.waiting);
}

export function isLobbyFull(lobby: Lobby) {
  return Object.keys(lobby.confirmed).length >= lobby.slotCount;
}

export function isLobbyPlayer(lobby: Lobby, userId: string | undefined) {
  if (!userId) return false;
  return Boolean(lobby.confirmed[userId] || lobby.waiting[userId]);
}

export function canManageLobby(
  role: GuildRole | null | undefined,
  lobby: Lobby,
  userId: string | undefined,
) {
  if (isGuildAdmin(role)) return true;
  return Boolean(userId && lobby.hostId === userId);
}

export function nudgeCooldownEndsAt(nudge: LobbyNudge | undefined) {
  if (!nudge?.at) return 0;
  return nudge.at.toMillis() + NUDGE_COOLDOWN_SECONDS * 1000;
}

export function roomNoticeCooldownEndsAt(
  notice: LobbyRoomNotice | null,
  cooldownSeconds: number,
) {
  if (!notice?.at) return 0;
  return notice.at.toMillis() + cooldownSeconds * 1000;
}

export function isRoomNoticeOnCooldown(
  notice: LobbyRoomNotice | null,
  cooldownSeconds: number,
  now = Date.now(),
) {
  return roomNoticeCooldownEndsAt(notice, cooldownSeconds) > now;
}

export function isNudgeOnCooldown(nudge: LobbyNudge | undefined, now = Date.now()) {
  return nudgeCooldownEndsAt(nudge) > now;
}
