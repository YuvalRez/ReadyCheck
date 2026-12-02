import Link from "next/link";
import { Crosshair } from "lucide-react";

import { APP_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function Logo({
  size = "md",
  withWordmark = true,
  href = "/",
}: {
  size?: "sm" | "md";
  withWordmark?: boolean;
  href?: string;
}) {
  const box = size === "sm" ? "h-8 w-8 rounded-lg" : "h-10 w-10 rounded-xl";
  const icon = size === "sm" ? "h-4 w-4" : "h-5 w-5";

  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 text-foreground"
    >
      <span
        className={cn(
          "grid place-items-center bg-gradient-to-br from-primary to-fuchsia-500 text-white shadow-[0_8px_24px_-10px_rgba(124,108,255,0.9)]",
          box,
        )}
      >
        <Crosshair className={icon} strokeWidth={2.4} />
      </span>

      {withWordmark ? (
        <span className="text-base font-semibold tracking-tight">
          {APP_NAME}
        </span>
      ) : null}
    </Link>
  );
}
