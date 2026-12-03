import type { Timestamp } from "firebase/firestore";

export type GuildRole = "owner" | "admin" | "member";

export type Guild = {
  id: string;
  name: string;
  description: string | null;
  ownerId: string;
  inviteCode: string;
  nudgeCooldownSeconds: number;
  noticeCooldownSeconds: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
};

export type GuildMember = {
  id: string;
  role: GuildRole;
  displayName: string;
  photoURL: string | null;
  joinedAt: Timestamp | null;
};

export type GuildServerStatus = "live" | "invalid";

export type GuildServer = {
  /** Discord guild (server) id; one entry per Discord server. */
  id: string;
  discordGuildId: string;
  code: string;
  inviteUrl: string;
  name: string;
  iconUrl: string | null;
  status: GuildServerStatus;
  addedBy: string;
  createdAt: Timestamp | null;
  lastCheckedAt: Timestamp | null;
};

export const ROLE_LABEL: Record<GuildRole, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
};

export function isGuildAdmin(role: GuildRole | null | undefined) {
  return role === "owner" || role === "admin";
}

export function canKick(actor: GuildRole, target: GuildRole) {
  if (actor === "owner") return target !== "owner";
  if (actor === "admin") return target === "member";
  return false;
}
