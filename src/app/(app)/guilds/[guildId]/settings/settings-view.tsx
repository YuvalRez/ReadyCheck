"use client";

import Link from "next/link";
import { ShieldAlert } from "lucide-react";

import { DeleteGuild } from "@/components/guilds/delete-guild";
import { DiscordServers } from "@/components/guilds/discord-servers";
import { GuildGames } from "@/components/guilds/guild-games";
import { GuildInviteCode } from "@/components/guilds/guild-invite-code";
import { GuildSettingsForm } from "@/components/guilds/guild-settings-form";
import { GuildTabs } from "@/components/guilds/guild-tabs";
import { useAuth } from "@/components/providers/auth-provider";
import { Spinner } from "@/components/ui/spinner";
import { useGuild, useGuildMembers } from "@/lib/guilds/hooks";
import { isGuildAdmin } from "@/lib/guilds/types";

export function GuildSettingsView({ guildId }: { guildId: string }) {
  const { user } = useAuth();
  const { guild, loading, error } = useGuild(guildId);
  const { members, loading: membersLoading } = useGuildMembers(guildId);

  const me = members.find((member) => member.id === user?.uid) ?? null;
  const admin = isGuildAdmin(me?.role);
  const owner = me?.role === "owner";

  if (loading || membersLoading) {
    return (
      <div className="mx-auto flex w-full max-w-3xl items-center justify-center gap-3 px-4 py-24 text-sm text-muted">
        <Spinner className="h-4 w-4 text-primary" />
        Loading settings
      </div>
    );
  }

  if (error || !guild) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
        <div className="rounded-2xl border border-border bg-surface/60 p-8 text-center">
          <h1 className="text-lg font-medium">
            {error ?? "This guild could not be found."}
          </h1>
          <p className="mt-1 text-sm text-muted">
            You may have been removed, or the link is out of date.
          </p>
          <Link
            href="/guilds"
            className="mt-6 inline-flex h-11 items-center justify-center rounded-xl border border-border bg-surface-2 px-4 text-sm font-medium transition-colors hover:border-primary/60 hover:bg-surface"
          >
            Back to your guilds
          </Link>
        </div>
      </div>
    );
  }

  if (!admin) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
        <GuildTabs guildId={guildId} />

        <div className="mt-6 flex flex-col items-center rounded-2xl border border-border bg-surface/60 p-8 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl border border-border bg-surface-2 text-muted">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <h1 className="mt-4 text-lg font-medium">Admins only</h1>
          <p className="mt-1 max-w-sm text-sm text-muted">
            Only this guild&apos;s owner and admins can open settings.
          </p>
          <Link
            href={`/guilds/${guildId}`}
            className="mt-6 inline-flex h-11 items-center justify-center rounded-xl border border-border bg-surface-2 px-4 text-sm font-medium transition-colors hover:border-primary/60 hover:bg-surface"
          >
            Back to guild
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <GuildTabs guildId={guildId} />

      <header className="mt-5">
        <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1.5 max-w-xl text-sm text-muted">
          Manage this guild&apos;s details, notifications, invite code, Discord
          servers, and games.
        </p>
      </header>

      <section className="mt-6 rounded-2xl border border-border bg-surface/70 p-5">
        <h2 className="text-sm font-medium">Guild details and notifications</h2>
        <p className="text-xs text-muted">
          The name and description appear on the guild overview. The cooldown
          controls how often hosts can resend a room notification.
        </p>

        <div className="mt-4">
          <GuildSettingsForm guild={guild} />
        </div>
      </section>

      <div className="mt-6">
        <GuildInviteCode guild={guild} canRotate />
      </div>

      <DiscordServers guildId={guildId} canManage />

      <GuildGames guildId={guildId} />

      {owner ? <DeleteGuild guild={guild} /> : null}
    </div>
  );
}
