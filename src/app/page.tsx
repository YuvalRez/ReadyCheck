"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "@/components/providers/auth-provider";
import { FullPageLoader } from "@/components/ui/spinner";

export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    router.replace(user ? "/guilds" : "/login");
  }, [loading, user, router]);

  return <FullPageLoader label="Warming up" />;
}
