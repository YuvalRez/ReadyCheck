"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { BellRing, ListOrdered, Users } from "lucide-react";

import { AuthForm } from "@/components/auth/auth-form";
import { Logo } from "@/components/brand/logo";
import { useAuth } from "@/components/providers/auth-provider";
import { FullPageLoader } from "@/components/ui/spinner";
import { APP_NAME } from "@/lib/constants";

const FEATURES = [
  {
    icon: Users,
    title: "Guilds, not strangers",
    body: "Invite-only crews. No random lobbies, no randoms in voice.",
  },
  {
    icon: BellRing,
    title: "One tap to fill a lobby",
    body: "Post the game and queue size — everyone in the guild gets pinged.",
  },
  {
    icon: ListOrdered,
    title: "A waitlist that moves",
    body: "Slots full? The next player is promoted automatically when one frees up.",
  },
];

export default function LoginPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && user) {
      router.replace("/guilds");
    }
  }, [loading, user, router]);

  if (loading) {
    return <FullPageLoader label="Checking your session" />;
  }

  if (user) {
    return <FullPageLoader label="Taking you to your guilds" />;
  }

  return (
    <div className="relative grid min-h-svh lg:grid-cols-2">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_15%_0%,rgba(124,108,255,0.18),transparent_70%),radial-gradient(50%_40%_at_90%_100%,rgba(52,211,153,0.10),transparent_70%)]"
      />

      <aside className="relative hidden flex-col justify-between border-r border-border/60 p-10 lg:flex xl:p-14">
        <Logo />

        <div className="max-w-md space-y-8">
          <div className="space-y-4">
            <h2 className="text-4xl font-semibold leading-[1.1] tracking-tight xl:text-5xl">
              Stop asking
              <br />
              &ldquo;anyone up for a game?&rdquo;
            </h2>
            <p className="text-sm leading-relaxed text-muted">
              {APP_NAME} turns that group-chat ritual into a lobby: pick the
              game, set the squad size, and let the guild come to you.
            </p>
          </div>

          <ul className="space-y-4">
            {FEATURES.map((feature) => (
              <li key={feature.title} className="flex gap-3">
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border bg-surface text-primary">
                  <feature.icon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-medium">{feature.title}</p>
                  <p className="text-sm text-muted">{feature.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-muted">
          Built for guilds that actually play together.
        </p>
      </aside>

      <main className="relative flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>

          <div className="rounded-2xl border border-border bg-surface/80 p-6 shadow-[0_30px_80px_-40px_rgba(0,0,0,0.9)] backdrop-blur sm:p-8">
            <AuthForm />
          </div>

          <p className="mt-6 text-center text-xs text-muted">
            By continuing, you agree to be a good teammate.
          </p>
        </div>
      </main>
    </div>
  );
}
