"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { FullPageLoader } from "@/components/ui/spinner";
import { useAuth } from "@/components/providers/auth-provider";

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return <FullPageLoader label="Checking your session" />;
  }

  return <>{children}</>;
}
