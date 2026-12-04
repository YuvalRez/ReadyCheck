import { z } from "zod";

export const profileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Use at least 2 characters")
    .max(32, "Use 32 characters or fewer"),
});
