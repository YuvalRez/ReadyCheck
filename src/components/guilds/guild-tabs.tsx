"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid, Settings, Swords } from "lucide-react";

import { useAuth } from "@/components/providers/auth-provider";
import { useGuildMembers } from "@/lib/guilds/hooks";
import { isGuildAdmin } from "@/lib/guilds/types";
import { cn } from "@/lib/utils";

export function GuildTabs({
  guildId,
  className,
}: {
  guildId: string;
  className?: string;
}) {
  const pathname = usePathname();
  const { user } = useAuth();
  const { members } = useGuildMembers(guildId);

  const me = members.find((member) => member.id === user?.uid) ?? null;
  const admin = isGuildAdmin(me?.role);
  const base = `/guilds/${guildId}`;

  const tabs = [
    {
      href: base,
      label: "Overview",
      icon: LayoutGrid,
      active: pathname === base,
    },
    {
      href: `${base}/lobbies`,
      label: "Lobbies",
      icon: Swords,
      active:
        pathname === `${base}/lobbies` ||
        pathname.startsWith(`${base}/lobbies/`),
    },
    ...(admin
      ? [
          {
            href: `${base}/settings`,
            label: "Settings",
            icon: Settings,
            active: pathname.startsWith(`${base}/settings`),
          },
        ]
      : []),
  ];

  return (
    <nav
      aria-label="Guild sections"
      className={cn(
        "flex gap-1 overflow-x-auto rounded-xl border border-border bg-surface/50 p-1",
        className,
      )}
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;

        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={tab.active ? "page" : undefined}
            className={cn(
              "flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors",
              tab.active
                ? "bg-surface-2 text-foreground shadow-sm"
                : "text-muted hover:bg-surface-2/60 hover:text-foreground",
            )}
          >
            <Icon className="h-4 w-4" />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
