"use client";

import { Download, Share, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};

const DISMISS_KEY = "parkezzy-install-dismissed";

/**
 * "Install ParkEzzy" card: Android/Chrome get a one-tap install button;
 * iPhones get the Share → Add to Home Screen hint. Hidden once installed
 * or dismissed.
 */
export function InstallPrompt() {
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone || localStorage.getItem(DISMISS_KEY)) return;

    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallEvent);
      setHidden(false);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    // iOS has no install event; show the manual hint instead.
    const showIos = setTimeout(() => {
      if (isIos) {
        setIos(true);
        setHidden(false);
      }
    }, 0);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      clearTimeout(showIos);
    };
  }, []);

  if (hidden || (!event && !ios)) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setHidden(true);
  };

  return (
    <div className="mt-6 flex items-start gap-3 rounded-2xl border border-brand/40 bg-brand-soft p-4">
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Install ParkEzzy on this phone</p>
        <p className="mt-0.5 text-sm text-muted">
          {ios ? (
            <>
              Tap <Share className="inline size-4 align-text-bottom" aria-label="Share" /> then{" "}
              <strong>Add to Home Screen</strong>. It opens full-screen and works offline.
            </>
          ) : (
            "Opens from your home screen, full-screen, and starts even without internet."
          )}
        </p>
        {event && (
          <Button
            className="mt-3"
            onClick={async () => {
              await event.prompt();
              await event.userChoice;
              setEvent(null);
              setHidden(true);
            }}
          >
            <Download className="size-4" aria-hidden="true" />
            Install app
          </Button>
        )}
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="flex size-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-surface"
      >
        <X className="size-5" aria-hidden="true" />
      </button>
    </div>
  );
}
