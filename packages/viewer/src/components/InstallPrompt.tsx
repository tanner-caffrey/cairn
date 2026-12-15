"use client";

import { useState, useEffect, useSyncExternalStore } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISSED_KEY = "cairn_install_dismissed";

function subscribeNoop() {
  return () => {};
}

function getIOSInstallPromptSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  if (localStorage.getItem(DISMISSED_KEY)) return false;
  const isIOSDevice = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const isStandalone = window.matchMedia("(display-mode: standalone)").matches;
  return isIOSDevice && !isStandalone;
}

export function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  const showIOSPrompt = useSyncExternalStore(
    subscribeNoop,
    getIOSInstallPromptSnapshot,
    () => false
  );

  useEffect(() => {
    if (localStorage.getItem(DISMISSED_KEY)) return;

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  };

  const handleDismiss = () => {
    setDismissed(true);
    setDeferredPrompt(null);
    localStorage.setItem(DISMISSED_KEY, "true");
  };

  const isIOS = showIOSPrompt && !deferredPrompt;
  const visible = !dismissed && (Boolean(deferredPrompt) || showIOSPrompt);

  if (!visible) return null;

  return (
    <div
      style={{
        position: "fixed",
        bottom: "var(--space-4)",
        left: "var(--space-4)",
        right: "var(--space-4)",
        maxWidth: "28rem",
        margin: "0 auto",
        padding: "var(--space-4)",
        background: "var(--color-bg-subtle)",
        color: "var(--color-text)",
        border: "1px solid var(--color-bg-deep)",
        zIndex: 1000,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
        <p style={{ margin: 0, fontSize: "var(--text-sm)", color: "var(--color-text)" }}>
          {isIOS
            ? 'Install Cairn: tap Share, then "Add to Home Screen"'
            : "Install Cairn for quick access"}
        </p>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
          {!isIOS && (
            <button
              type="button"
              onClick={handleInstall}
              style={{
                padding: "var(--space-2) var(--space-4)",
                background: "var(--color-accent)",
                color: "var(--color-bg)",
                border: "1px solid var(--color-accent)",
                fontFamily: "var(--font-mono)",
                cursor: "pointer",
                fontSize: "var(--text-xs)",
                letterSpacing: "0.03em",
              }}
            >
              Install
            </button>
          )}
          <button
            type="button"
            onClick={handleDismiss}
            style={{
              padding: "var(--space-2) var(--space-4)",
              background: "transparent",
              color: "var(--color-text-muted)",
              border: "1px solid var(--color-text-subtle)",
              fontFamily: "var(--font-mono)",
              cursor: "pointer",
              fontSize: "var(--text-xs)",
              letterSpacing: "0.03em",
            }}
          >
            {isIOS ? "Got it" : "Not now"}
          </button>
        </div>
      </div>
    </div>
  );
}
