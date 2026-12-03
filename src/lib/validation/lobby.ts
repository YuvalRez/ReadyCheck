import { z } from "zod";

import { MAX_LOBBY_SLOTS, MIN_LOBBY_SLOTS } from "@/lib/lobbies/types";

export const customGameNameSchema = z
  .string()
  .trim()
  .min(1, "Give the game a name")
  .max(48, "Use 48 characters or fewer");

export const lobbyGameIdSchema = z
  .string()
  .trim()
  .min(1, "Pick a game")
  .max(80);

export const lobbyModeSchema = z
  .string()
  .trim()
  .min(1, "Add a mode")
  .max(32, "Use 32 characters or fewer");

export const lobbyNoteSchema = z
  .string()
  .trim()
  .max(200, "Use 200 characters or fewer");

export const lobbySlotCountSchema = z.coerce
  .number()
  .int()
  .min(MIN_LOBBY_SLOTS)
  .max(MAX_LOBBY_SLOTS);

export const lobbyStartTimeSchema = z
  .string()
  .trim()
  .nullable()
  .refine((value) => !value || !Number.isNaN(new Date(value).getTime()), {
    message: "Pick a valid date and time",
  });

export const createLobbySchema = z.object({
  gameId: lobbyGameIdSchema,
  gameName: z.string().trim().min(1).max(48),
  mode: lobbyModeSchema,
  note: lobbyNoteSchema,
  slotCount: lobbySlotCountSchema,
  serverId: z.string().trim().min(1).nullable(),
  startsAt: lobbyStartTimeSchema,
});

export type CreateLobbyValues = z.infer<typeof createLobbySchema>;
