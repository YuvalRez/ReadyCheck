"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/components/providers/auth-provider";
import { createGuild, GuildError } from "@/lib/guilds/api";
import { createGuildSchema } from "@/lib/validation/guild";

export function CreateGuildForm({
  onCreated,
}: {
  onCreated?: (guildId: string) => void;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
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

    if (!user) {
      setFormError("You need to be signed in.");
      return;
    }

    setPending(true);

    try {
      const { guildId } = await createGuild(user, parsed.data);
      onCreated?.(guildId);
      router.push(`/guilds/${guildId}`);
    } catch (error) {
      setFormError(
        error instanceof GuildError
          ? error.message
          : "Could not create the guild. Please try again.",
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

      <Input
        label="Description (optional)"
        name="description"
        placeholder="Who is this guild for?"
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
        Create guild
      </Button>
    </form>
  );
}
