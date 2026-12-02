import { z } from "zod";

import { parseDiscordInviteCode } from "@/lib/guilds/discord";

export const guildNameSchema = z
  .string()
  .trim()
  .min(2, "Use at least 2 characters")
  .max(48, "Use 48 characters or fewer");

export const guildDescriptionSchema = z
  .string()
  .trim()
  .max(200, "Use 200 characters or fewer");

export const createGuildSchema = z.object({
  name: guildNameSchema,
  description: guildDescriptionSchema,
});

export const inviteCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-HJ-NP-Z2-9]{8}$/, "Codes are 8 letters and numbers");

export const discordInviteSchema = z
  .string()
  .trim()
  .min(1, "Paste a Discord invite link")
  .max(200, "That link is too long")
  .superRefine((value, ctx) => {
    if (!parseDiscordInviteCode(value)) {
      ctx.addIssue({
        code: "custom",
        message: "Use a discord.gg invite link, or just the code.",
      });
    }
  });

export type CreateGuildValues = z.infer<typeof createGuildSchema>;
