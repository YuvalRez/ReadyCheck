import type { Timestamp } from "firebase/firestore";

export type AppNotificationType = "nudge" | "notice" | "lobby";

export type AppNotification = {
  id: string;
  type: AppNotificationType;
  title: string;
  body: string;
  /** In-app path to the lobby this notification came from. */
  url: string;
  guildId: string;
  guildName: string;
  lobbyId: string;
  lobbyName: string;
  actorId: string;
  actorName: string;
  read: boolean;
  createdAt: Timestamp | null;
};

export type PushRequest = {
  guildId: string;
  lobbyId: string;
  type: AppNotificationType;
  /** Required for nudges: the confirmed player being nudged. */
  targetId?: string;
};
