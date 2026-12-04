"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Crown,
  ShieldCheck,
  Trash2,
  UserMinus,
} from "lucide-react";

import { GuildInviteCode } from "@/components/guilds/guild-invite-code";
import { GuildTabs } from "@/components/guilds/guild-tabs";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  GuildError,
  leaveGuild,
  removeMember,
  setMemberRole,
} from "@/lib/guilds/api";
import { useGuild, useGuildMembers } from "@/lib/guilds/hooks";
import {
  ROLE_LABEL,
  canKick,
  type GuildRole,
} from "@/lib/guilds/types";
import { initials } from "@/lib/utils";

export function GuildView({ guildId }: { guildId: string }) {
  const { user } = useAuth();
  const { guild, loading, error } = useGuild(guildId);
  const { members, loading: membersLoading, error: membersError } =
    useGuildMembers(guildId);

  const [actionError, setActionError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const me = members.find((member) => member.id === user?.uid) ?? null;
  const myRole: GuildRole | null = me?.role ?? null;

  async function handleRoleChange(memberId: string, role: "admin" | "member") {
    setActionError(null);
    setBusyAction(`role:${memberId}`);

    try {
      await setMemberRole(guildId, memberId, role);
    } catch (roleError) {
      setActionError(
        roleError instanceof GuildError
          ? roleError.message
          : "Could not change that role.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRemove(memberId: string, name: string) {
    if (!user) return;
    if (!window.confirm(`Remove ${name} from this guild?`)) return;

    setActionError(null);
    setBusyAction(`remove:${memberId}`);

    try {
      await removeMember(user, guildId, {
        id: memberId,
        displayName: name,
      });
    } catch (removeError) {
      setActionError(
        removeError instanceof GuildError
          ? removeError.message
          : "Could not remove that member.",
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleLeave() {
    if (!user) return;
    if (!window.confirm("Leave this guild?")) return;

    setActionError(null);
    setBusyAction("leave");

    try {
      await leaveGuild(user, guildId);
    } catch (leaveError) {
      setActionError(
        leaveError instanceof GuildError
          ? leaveError.message
          : "Could not leave the guild.",
      );
      setBusyAction(null);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto flex w-full max-w-3xl items-center justify-center gap-3 px-4 py-24 text-sm text-muted">
        <Spinner className="h-4 w-4 text-primary" />
        Loading guild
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

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <Link
        href="/guilds"
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        All guilds
      </Link>

      <header className="mt-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">
              {guild.name}
            </h1>
            <p className="mt-1.5 max-w-xl text-sm text-muted">
              {guild.description || "No description yet."}
            </p>
          </div>

          {myRole && myRole !== "owner" ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLeave}
              loading={busyAction === "leave"}
              className="text-danger hover:bg-danger/10 hover:text-danger"
            >
              <UserMinus className="h-4 w-4" />
              Leave
            </Button>
          ) : null}
        </div>
      </header>

      <GuildTabs guildId={guildId} className="mt-5" />

      {actionError ? (
        <p
          role="alert"
          className="mt-5 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
        >
          {actionError}
        </p>
      ) : null}

      <div className="mt-6">
        <GuildInviteCode guild={guild} />
      </div>

      <section className="mt-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-medium">
            Members
            {members.length > 0 ? (
              <span className="ml-2 text-muted">{members.length}</span>
            ) : null}
          </h2>
        </div>

        {membersError ? (
          <p className="mt-3 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">
            {membersError}
          </p>
        ) : membersLoading ? (
          <div className="mt-3 flex items-center gap-2 text-sm text-muted">
            <Spinner className="h-4 w-4" />
            Loading members
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface/50">
            {members.map((member) => {
              const isSelf = member.id === user?.uid;
              const canRemove = myRole ? canKick(myRole, member.role) : false;
              const canChangeRole = myRole === "owner" && member.role !== "owner";

              return (
                <li
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {member.photoURL ? (
                      // eslint-disable-next-line @next/next/no-img-element -- provider avatar, not an optimised asset
                      <img
                        src={member.photoURL}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-9 w-9 shrink-0 rounded-full border border-border object-cover"
                      />
                    ) : (
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-border bg-surface-2 text-xs font-semibold text-muted">
                        {initials(member.displayName)}
                      </span>
                    )}

                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {member.displayName}
                        {isSelf ? (
                          <span className="ml-1.5 text-xs text-muted">you</span>
                        ) : null}
                      </p>
                      <p className="flex items-center gap-1 text-xs text-muted">
                        {member.role === "owner" ? (
                          <Crown className="h-3 w-3 text-amber-300" />
                        ) : member.role === "admin" ? (
                          <ShieldCheck className="h-3 w-3 text-primary" />
                        ) : null}
                        {ROLE_LABEL[member.role]}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    {canChangeRole ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={busyAction === `role:${member.id}`}
                        onClick={() =>
                          handleRoleChange(
                            member.id,
                            member.role === "admin" ? "member" : "admin",
                          )
                        }
                      >
                        {member.role === "admin" ? "Make member" : "Make admin"}
                      </Button>
                    ) : null}

                    {canRemove ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={busyAction === `remove:${member.id}`}
                        onClick={() =>
                          handleRemove(member.id, member.displayName)
                        }
                        className="text-danger hover:bg-danger/10 hover:text-danger"
                        aria-label={`Remove ${member.displayName}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
