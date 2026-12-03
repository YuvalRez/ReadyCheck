"use client";

import { useState } from "react";
import { Check, Copy, RefreshCw } from "lucide-react";

import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { GuildError, rotateInviteCode } from "@/lib/guilds/api";
import type { Guild } from "@/lib/guilds/types";

export function GuildInviteCode({
  guild,
  canRotate = false,
}: {
  guild: Guild;
  canRotate?: boolean;
}) {
  const { user } = useAuth();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(guild.inviteCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Could not copy the code. Select it manually.");
    }
  }

  async function handleRotate() {
    if (!user) return;

    setError(null);
    setBusy(true);

    try {
      await rotateInviteCode(guild.id, user.uid);
    } catch (rotateError) {
      setError(
        rotateError instanceof GuildError
          ? rotateError.message
          : "Could not rotate the invite code.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-surface/70 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium">Invite code</h2>
          <p className="text-xs text-muted">
            {canRotate
              ? "Anyone with this code can join. Rotate it to revoke the old one."
              : "Share this code so others can join this guild. An owner or admin can rotate it."}
          </p>
        </div>

        {canRotate ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={handleRotate}
            loading={busy}
          >
            <RefreshCw className="h-4 w-4" />
            Rotate
          </Button>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <code className="rounded-xl border border-border bg-background px-4 py-2.5 font-mono text-lg tracking-[0.35em] text-foreground">
          {guild.inviteCode}
        </code>

        <Button variant="ghost" size="sm" onClick={handleCopy}>
          {copied ? (
            <Check className="h-4 w-4 text-accent" />
          ) : (
            <Copy className="h-4 w-4" />
          )}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
        >
          {error}
        </p>
      ) : null}
    </section>
  );
}
