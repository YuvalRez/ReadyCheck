"use client";

import { useEffect, useState } from "react";
import { Megaphone } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  isRoomNoticeOnCooldown,
  roomNoticeCooldownEndsAt,
  type LobbyRoomNotice,
} from "@/lib/lobbies/types";

function useTicker(active: boolean) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!active) return;

    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active]);

  return now;
}

export function RoomNoticeButton({
  notice,
  cooldownSeconds,
  pending,
  onNotify,
}: {
  notice: LobbyRoomNotice | null;
  cooldownSeconds: number;
  pending: boolean;
  onNotify: () => void;
}) {
  const endsAt = roomNoticeCooldownEndsAt(notice, cooldownSeconds);
  const now = useTicker(isRoomNoticeOnCooldown(notice, cooldownSeconds));
  const remaining = Math.max(0, Math.ceil((endsAt - now) / 1000));
  const cooling = remaining > 0;

  return (
    <Button
      variant="secondary"
      loading={pending}
      disabled={cooling}
      onClick={onNotify}
      title={
        cooling
          ? "Wait for the notification cooldown"
          : "Send another notification to everyone in this lobby"
      }
    >
      {!pending ? <Megaphone className="h-4 w-4" /> : null}
      {cooling ? `Notify room (${remaining}s)` : "Notify room"}
    </Button>
  );
}
