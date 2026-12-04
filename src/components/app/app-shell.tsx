"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { signOut } from "firebase/auth";

import { Logo } from "@/components/brand/logo";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { PushRegistrar } from "@/components/notifications/push-registrar";
import { useAuth } from "@/components/providers/auth-provider";
import { InstallApp } from "@/components/pwa/install-app";
import { Button } from "@/components/ui/button";
import { auth, useFirebaseEmulators } from "@/lib/firebase/client";
import { unregisterFromPush } from "@/lib/notifications/api";
import { useUserProfile } from "@/lib/profile/hooks";
import { initials } from "@/lib/utils";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { profile } = useUserProfile(user?.uid);
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const displayName = profile?.displayName ?? user?.displayName ?? "Player";
  const photoURL = profile ? profile.photoURL : user?.photoURL;

  async function handleSignOut() {
    setSigningOut(true);

    try {
      // Revoke this browser's push token so a signed-out device stops receiving
      // this account's nudges. Push is re-enabled on the next sign-in when the
      // browser still has notification permission.
      await unregisterFromPush();
      await signOut(auth);
      router.replace("/login");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="flex min-h-svh flex-col">
      <PushRegistrar />
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo size="sm" />
            {useFirebaseEmulators ? (
              <span className="hidden rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-amber-300 sm:inline">
                Emulator
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <InstallApp />
            <NotificationBell />

            <Link
              href="/profile"
              aria-label="Edit your profile"
              className="flex items-center gap-2.5 rounded-xl p-1 transition-colors hover:bg-surface-2"
            >
              <Avatar name={displayName} photoURL={photoURL} />
              <span className="hidden leading-tight sm:block">
                <span className="block max-w-40 truncate text-sm font-medium">
                  {displayName}
                </span>
                <span className="block max-w-40 truncate text-xs text-muted">
                  {user?.email}
                </span>
              </span>
            </Link>

            <Button
              variant="ghost"
              size="sm"
              onClick={handleSignOut}
              loading={signingOut}
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>
    </div>
  );
}

function Avatar({
  name,
  photoURL,
}: {
  name?: string | null;
  photoURL?: string | null;
}) {
  if (photoURL) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- provider avatar, not an optimised asset
      <img
        src={photoURL}
        alt=""
        referrerPolicy="no-referrer"
        className="h-9 w-9 rounded-full border border-border object-cover"
      />
    );
  }

  return (
    <span className="grid h-9 w-9 place-items-center rounded-full border border-border bg-surface-2 text-xs font-semibold text-muted">
      {initials(name)}
    </span>
  );
}
