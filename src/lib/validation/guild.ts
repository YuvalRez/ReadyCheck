import { z } from "zod";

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

export type CreateGuildValues = z.infer<typeof createGuildSchema>;
