"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";

import { Button } from "@/components/ui/button";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
};

const PROMPT_EVENT = "readycheck:installprompt";

// Chrome can fire `beforeinstallprompt` before React finishes hydrating, so
// capture it at module load and keep it until the header renders.
let deferredPrompt: InstallPromptEvent | null = null;

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as InstallPromptEvent;
    window.dispatchEvent(new Event(PROMPT_EVENT));
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    window.dispatchEvent(new Event(PROMPT_EVENT));
  });
}

function runningStandalone() {
  if (typeof window === "undefined") return false;

  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone ===
      true
  );
}

/**
 * Shows Chrome's real install prompt. The browser only fires
 * `beforeinstallprompt` once the manifest and a service worker are in place,
 * so this stays hidden on browsers that cannot install the app.
 */
export function InstallApp() {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(
    null,
  );
  const [installed, setInstalled] = useState(runningStandalone);

  useEffect(() => {
    function syncPrompt() {
      setPromptEvent(deferredPrompt);
    }

    function handleInstalled() {
      setInstalled(true);
    }

    syncPrompt();
    window.addEventListener(PROMPT_EVENT, syncPrompt);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      window.removeEventListener(PROMPT_EVENT, syncPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  if (installed || !promptEvent) return null;

  async function handleInstall() {
    const event = promptEvent;
    if (!event) return;

    // Only one prompt can be shown per captured event.
    deferredPrompt = null;
    setPromptEvent(null);
    await event.prompt();
    await event.userChoice;
  }

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={handleInstall}
      aria-label="Install Ready Check"
    >
      <Download className="h-4 w-4" />
      <span className="hidden sm:inline">Install</span>
    </Button>
  );
}
