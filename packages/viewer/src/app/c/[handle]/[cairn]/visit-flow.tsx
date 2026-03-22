"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { BlessingConfig, TokenConfig } from "@cairn-garden/sdk";
import { Button } from "@/components/ui/Button";
import { TextArea } from "@/components/ui/TextArea";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import styles from "./visit-flow.module.css";

type FlowState = "before-visit" | "after-visit" | "after-token";

interface Props {
  cairnUri: string;
  blessingConfig?: BlessingConfig;
  tokenConfig?: TokenConfig;
  isLoggedIn: boolean;
}

export function VisitFlow({
  cairnUri,
  blessingConfig,
  tokenConfig,
  isLoggedIn,
}: Props) {
  const [state, setState] = useState<FlowState>("before-visit");
  const [visitUri, setVisitUri] = useState<string | null>(null);
  const [tokenText, setTokenText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const isOnline = useOnlineStatus();

  if (!isOnline) {
    return (
      <div className={styles.offline}>
        <p>You&apos;re offline. Connect to visit this cairn.</p>
      </div>
    );
  }

  if (!isLoggedIn) {
    return (
      <div className={styles.authPrompt}>
        <p>Sign in to visit this cairn and leave a token.</p>
        <Link href="/login">
          <Button variant="secondary">Sign in</Button>
        </Link>
      </div>
    );
  }

  const handleVisit = async () => {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/cairns/visit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cairnUri }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Visit failed");
      }

      const data = await res.json();
      setVisitUri(data.visit.uri);
      setState("after-visit");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const handleLeaveToken = async () => {
    if (!visitUri) return;
    setLoading(true);
    setError(null);

    try {
      const content = tokenText
        ? { $type: "text", text: tokenText }
        : { $type: "symbol", symbol: tokenConfig?.defaultSymbol || "stone" };

      const res = await fetch("/api/cairns/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cairnUri,
          visitUri,
          content,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to leave token");
      }

      setState("after-token");
      setTokenText("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  if (state === "after-token") {
    return (
      <div className={styles.confirmation}>
        <span className={styles.confirmIcon}>
          {blessingConfig?.symbol || "✦"}
        </span>
        <p className={styles.confirmText}>Your token has been left.</p>
        {blessingConfig?.enabled && (
          <p className={styles.blessingReceived}>
            You now carry: {blessingConfig.text}
          </p>
        )}
        <Button
          variant="ghost"
          onClick={() => {
            setState("before-visit");
            setVisitUri(null);
          }}
        >
          Visit again
        </Button>
      </div>
    );
  }

  if (state === "after-visit") {
    return (
      <div className={styles.tokenArea}>
        <h3 className={styles.tokenTitle}>Leave a token</h3>

        {error && <div className={styles.error}>{error}</div>}

        {tokenConfig?.allowText !== false && (
          <TextArea
            value={tokenText}
            onChange={(e) => setTokenText(e.target.value)}
            placeholder={tokenConfig?.prompt || "Leave a token..."}
            rows={3}
            disabled={loading}
          />
        )}

        <div className={styles.tokenActions}>
          <Button onClick={handleLeaveToken} disabled={loading}>
            {loading ? "Leaving token..." : "Leave a token"}
          </Button>
          <Button
            variant="ghost"
            onClick={() => setState("after-token")}
            disabled={loading}
          >
            Skip
          </Button>
        </div>
      </div>
    );
  }

  // before-visit
  return (
    <div className={styles.visitArea}>
      {error && <div className={styles.error}>{error}</div>}

      <Button onClick={handleVisit} disabled={loading}>
        {loading ? "Visiting..." : "Visit this cairn"}
      </Button>

      <p className={styles.visitHint}>
        Visiting creates a record in your ATProto repo.
      </p>
    </div>
  );
}
