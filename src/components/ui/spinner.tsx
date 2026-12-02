import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

export function Spinner({ className }: { className?: string }) {
  return (
    <Loader2
      aria-hidden
      className={cn("animate-spin text-current", className)}
    />
  );
}

export function FullPageLoader({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-3 text-muted">
      <Spinner className="h-6 w-6 text-primary" />
      <p className="text-sm">{label}…</p>
    </div>
  );
}
