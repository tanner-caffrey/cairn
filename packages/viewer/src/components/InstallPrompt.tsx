"use client";

import { useState, useEffect } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isIOSDevice = /iPad|iPhone|iPod/.test(navigator.userAgent);
    setIsIOS(isIOSDevice);

    const dismissed = localStorage.getItem("cairn_install_dismissed");
    if (dismissed) return;

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setShowPrompt(true);
    };

    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    setShowPrompt(false);
  };

  const handleDismiss = () => {
    setShowPrompt(false);
    localStorage.setItem("cairn_install_dismissed", "true");
  };

  if (!showPrompt && !isIOS) return null;

  return (
    <div
      style={{
        position: "fixed",
        bottom: "var(--space-4)",
        left: "var(--space-4)",
        right: "var(--space-4)",
        padding: "var(--space-4)",
        background: "var(--color-bg-secondary)",
        border: "1px solid var(--color-border)",
        zIndex: 1000,
      }}
    >
      <div className="stack" style={{ gap: "var(--space-3)" }}>
        <p className="text-sm" style={{ margin: 0 }}>
          {isIOS
            ? "Install Cairn: tap Share, then \"Add to Home Screen\""
            : "Install Cairn for quick access"}
        </p>
        <div className="row" style={{ gap: "var(--space-3)" }}>
          {!isIOS && (
            <button
              onClick={handleInstall}
              style={{
                padding: "var(--space-2) var(--space-4)",
                background: "var(--color-fg)",
                color: "var(--color-bg)",
                border: "none",
                cursor: "pointer",
                fontSize: "var(--text-sm)",
              }}
            >
              Install
            </button>
          )}
          <button
            onClick={handleDismiss}
            style={{
              padding: "var(--space-2) var(--space-4)",
              background: "transparent",
              border: "1px solid var(--color-border)",
              cursor: "pointer",
              fontSize: "var(--text-sm)",
            }}
          >
            {isIOS ? "Got it" : "Not now"}
          </button>
        </div>
      </div>
    </div>
  );
}
