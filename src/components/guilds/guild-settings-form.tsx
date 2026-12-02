"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { GuildError, updateGuild } from "@/lib/guilds/api";
import type { Guild } from "@/lib/guilds/types";
import { createGuildSchema } from "@/lib/validation/guild";

export function GuildSettingsForm({
  guild,
  onSaved,
}: {
  guild: Guild;
  onSaved?: () => void;
}) {
  const [name, setName] = useState(guild.name);
  const [description, setDescription] = useState(guild.description ?? "");
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    description?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const parsed = createGuildSchema.safeParse({ name, description });

    if (!parsed.success) {
      const errors: typeof fieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if ((key === "name" || key === "description") && !errors[key]) {
          errors[key] = issue.message;
        }
      }
      setFieldErrors(errors);
      return;
    }

    setPending(true);

    try {
      await updateGuild(guild.id, parsed.data);
      onSaved?.();
    } catch (error) {
      const code =
        error && typeof error === "object" && "code" in error
          ? String((error as { code: unknown }).code)
          : "";

      setFormError(
        error instanceof GuildError
          ? error.message
          : code.includes("permission-denied")
            ? "Only owners and admins can edit this guild."
            : "Could not save your changes. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit} noValidate>
      <Input
        label="Guild name"
        name="name"
        placeholder="e.g. Late Night Queue"
        maxLength={48}
        autoFocus
        value={name}
        error={fieldErrors.name}
        onChange={(event) => {
          setName(event.target.value);
          setFieldErrors((current) => ({ ...current, name: undefined }));
        }}
      />

      <Textarea
        label="Description (optional)"
        name="description"
        placeholder="Who is this guild for?"
        rows={4}
        maxLength={200}
        value={description}
        error={fieldErrors.description}
        hint="Up to 200 characters."
        onChange={(event) => {
          setDescription(event.target.value);
          setFieldErrors((current) => ({
            ...current,
            description: undefined,
          }));
        }}
      />

      {formError ? (
        <p
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
        >
          {formError}
        </p>
      ) : null}

      <Button type="submit" className="w-full" loading={pending}>
        Save changes
      </Button>
    </form>
  );
}
