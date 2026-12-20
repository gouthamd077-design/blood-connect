"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { WifiOff, Download } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function OfflineBanner({ demoMode = false }: { demoMode?: boolean }) {
  const isOnline = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true
  );
  const offline = !isOnline;
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Non-fatal in unsupported / private contexts
      });
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  async function triggerInstall() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    setInstallPrompt(null);
  }

  return (
    <>
      {demoMode && (
        <div
          role="note"
          className="border-b border-[#E8D2A3] bg-[#FDF2DC] px-4 py-1.5 text-center text-[13px] font-medium text-[#734809]"
        >
          Fictional demo environment for Mandya pilot evaluation — records shown
          are simulated and not live hospital stock.
        </div>
      )}
      {offline && (
        <div
          role="alert"
          className="flex items-center justify-center gap-2 bg-[#751D29] px-4 py-2.5 text-[14px] font-medium text-white"
        >
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            You appear to be offline. Any previously loaded availability may not
            be current.
          </span>
        </div>
      )}
      {installPrompt && !offline && (
        <div className="fixed bottom-4 right-4 z-50 hidden sm:block">
          <button
            type="button"
            onClick={triggerInstall}
            className="bc-btn-neutral shadow-md !min-h-[44px] !text-[14px]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Install BloodConnect app
          </button>
        </div>
      )}
    </>
  );
}
