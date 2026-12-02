"use client";

import { useState } from "react";

import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DiscordInviteError } from "@/lib/guilds/discord";
import { addGuildServer } from "@/lib/guilds/servers";
import { discordInviteSchema } from "@/lib/validation/guild";

export function AddDiscordServerForm({
  guildId,
  onAdded,
}: {
  guildId: string;
  onAdded?: () => void;
}) {
  const { user } = useAuth();
  const [link, setLink] = useState("");
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const parsed = discordInviteSchema.safeParse(link);

    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message);
      return;
    }

    if (!user) {
      setFormError("You need to be signed in.");
      return;
    }

    setPending(true);

    try {
      await addGuildServer(guildId, user.uid, parsed.data);
      onAdded?.();
    } catch (error) {
      setFormError(
        error instanceof DiscordInviteError
          ? error.message
          : "Could not add that server. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit} noValidate>
      <Input
        label="Invite link"
        name="link"
        placeholder="https://discord.gg/..."
        autoFocus
        inputMode="url"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={link}
        error={fieldError}
        hint="We check the invite with Discord and fill in the server name and icon."
        onChange={(event) => {
          setLink(event.target.value);
          setFieldError(undefined);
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
        Add server
      </Button>
    </form>
  );
}
