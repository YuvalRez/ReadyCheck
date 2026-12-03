"use client";

import Link from "next/link";
import { Bell } from "lucide-react";

import { useAuth } from "@/components/providers/auth-provider";
import { useNotifications } from "@/lib/notifications/api";

export function NotificationBell() {
  const { user } = useAuth();
  const { unread } = useNotifications(user?.uid);

  return (
    <Link
      href="/notifications"
      aria-label={
        unread > 0
          ? `Notifications, ${unread} unread`
          : "Notifications"
      }
      className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface-2 hover:text-foreground"
    >
      <Bell className="h-4 w-4" />
      {unread > 0 ? (
        <span
          aria-hidden="true"
          className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-white"
        >
          {unread > 9 ? "9+" : unread}
        </span>
      ) : null}
    </Link>
  );
}
