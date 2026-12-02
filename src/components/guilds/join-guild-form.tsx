"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/components/providers/auth-provider";
import { GuildError, joinGuildWithCode } from "@/lib/guilds/api";
import { inviteCodeSchema } from "@/lib/validation/guild";

export function JoinGuildForm({
  onJoined,
}: {
  onJoined?: (guildId: string) => void;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const [code, setCode] = useState("");
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const parsed = inviteCodeSchema.safeParse(code);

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
      const { guildId } = await joinGuildWithCode(user, parsed.data);
      onJoined?.(guildId);
      router.push(`/guilds/${guildId}`);
    } catch (error) {
      setFormError(
        error instanceof GuildError
          ? error.message
          : "Could not join that guild. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit} noValidate>
      <Input
        label="Invite code"
        name="code"
        placeholder="ABCD2345"
        maxLength={8}
        autoFocus
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        inputMode="text"
        className="text-center font-mono text-lg uppercase tracking-[0.35em]"
        value={code}
        error={fieldError}
        hint="8 characters, from whoever invited you."
        onChange={(event) => {
          setCode(event.target.value.toUpperCase().replace(/\s/g, ""));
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
        Join guild
      </Button>
    </form>
  );
}
