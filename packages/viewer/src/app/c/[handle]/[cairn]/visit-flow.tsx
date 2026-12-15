"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type {
  BlobRef,
  CharmConfig,
  CharmRecord,
  TokenConfig,
} from "@cairn-garden/sdk";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { TextArea } from "@/components/ui/TextArea";
import { ImageUpload } from "@/components/ImageUpload";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import styles from "./visit-flow.module.css";

const SYMBOL_OPTIONS = [
  { value: "stone", label: "Stone", icon: "●" },
  { value: "flower", label: "Flower", icon: "✿" },
  { value: "candle", label: "Candle", icon: "◉" },
  { value: "leaf", label: "Leaf", icon: "❧" },
] as const;

function getSymbolDisplay(value: string) {
  const found = SYMBOL_OPTIONS.find((s) => s.value === value.toLowerCase());
  if (found) return found;
  return {
    value,
    label: value.charAt(0).toUpperCase() + value.slice(1),
    icon: "✦",
  };
}

interface GrantedCharm {
  text?: string;
  symbol?: string;
}

interface VisitFlowProps {
  cairnUri: string;
  charmConfig?: CharmConfig;
  tokenConfig?: TokenConfig;
  isLoggedIn: boolean;
  hasVisited: boolean;
  initialVisitUri?: string | null;
  currentCharm?: CharmRecord | null;
}

export function VisitFlow({
  cairnUri,
  charmConfig,
  tokenConfig,
  isLoggedIn,
  hasVisited,
  initialVisitUri,
  currentCharm,
}: VisitFlowProps) {
  const defaultSymbol = tokenConfig?.defaultSymbol || "stone";
  const visitorChoosesSymbol = tokenConfig?.visitorChoosesSymbol !== false;
  const allowText = tokenConfig?.allowText !== false;
  const allowImage = tokenConfig?.allowImage === true;
  const allowLink = tokenConfig?.allowLink === true;

  const [visited, setVisited] = useState(hasVisited);
  const [visitUri, setVisitUri] = useState<string | null>(
    initialVisitUri ?? null
  );
  const [selectedSymbol, setSelectedSymbol] = useState(defaultSymbol);
  const [tokenText, setTokenText] = useState("");
  const [tokenImage, setTokenImage] = useState<BlobRef | null>(null);
  const [imageAlt, setImageAlt] = useState("");
  const [tokenLink, setTokenLink] = useState("");
  const [uploadResetKey, setUploadResetKey] = useState(0);

  const [carriedCharmCairn, setCarriedCharmCairn] = useState<string | null>(
    currentCharm?.value.cairn ?? null
  );
  const [acceptReplacementCharm, setAcceptReplacementCharm] = useState(false);
  const [charmGranted, setCharmGranted] = useState<GrantedCharm | null>(null);

  const [visiting, setVisiting] = useState(false);
  const [submittingToken, setSubmittingToken] = useState(false);
  const [tokenNotice, setTokenNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const router = useRouter();
  const isOnline = useOnlineStatus();

  if (!isOnline) {
    return (
      <div className={`${styles.card} ${styles.offline}`}>
        <p>You&apos;re offline. Connect to visit this cairn.</p>
      </div>
    );
  }

  if (!isLoggedIn) {
    return (
      <div className={`${styles.card} ${styles.authPrompt}`}>
        <p>Sign in with your ATProto account to visit or leave a token.</p>
        <Link href="/login">
          <Button variant="secondary">Sign in</Button>
        </Link>
      </div>
    );
  }

  const hasDifferentCharm =
    Boolean(charmConfig?.enabled) &&
    Boolean(carriedCharmCairn) &&
    carriedCharmCairn !== cairnUri;

  const shouldAcceptCharm = hasDifferentCharm ? acceptReplacementCharm : true;

  const handleMarkVisit = async () => {
    setVisiting(true);
    setError(null);
    setTokenNotice(null);

    try {
      const res = await fetch("/api/cairns/visit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cairnUri,
          acceptCharm: shouldAcceptCharm,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not record visit");
      }

      if (data.visit?.uri) {
        setVisitUri(data.visit.uri);
      }
      setVisited(true);

      if (data.charmGranted) {
        setCharmGranted(data.charmGranted);
        setCarriedCharmCairn(cairnUri);
        setAcceptReplacementCharm(false);
      }

      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setVisiting(false);
    }
  };

  const handleLeaveToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setTokenNotice(null);

    const trimmedText = allowText ? tokenText.trim() : "";
    const trimmedLink = allowLink ? tokenLink.trim() : "";
    const activeSymbol = visitorChoosesSymbol ? selectedSymbol : defaultSymbol;

    if (allowImage && tokenImage && trimmedLink) {
      setError("Attach either an image or a link for a single token.");
      return;
    }

    if (trimmedLink) {
      try {
        const parsed = new URL(trimmedLink);
        if (parsed.protocol !== "https:") {
          setError("Links must begin with https://");
          return;
        }
      } catch {
        setError("Please enter a valid https:// URL.");
        return;
      }
    }

    let content: Record<string, unknown>;
    if (allowImage && tokenImage) {
      content = {
        $type: "image",
        image: tokenImage,
        ...(imageAlt.trim() ? { alt: imageAlt.trim() } : {}),
        ...(trimmedText ? { text: trimmedText } : {}),
        symbol: activeSymbol,
      };
    } else if (trimmedLink) {
      content = {
        $type: "link",
        url: trimmedLink,
        ...(trimmedText ? { text: trimmedText } : {}),
        symbol: activeSymbol,
      };
    } else if (trimmedText) {
      content = {
        $type: "text",
        text: trimmedText,
        symbol: activeSymbol,
      };
    } else {
      content = {
        $type: "symbol",
        symbol: activeSymbol,
      };
    }

    setSubmittingToken(true);

    try {
      const res = await fetch("/api/cairns/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cairnUri,
          ...(visitUri ? { visitUri } : {}),
          content,
          acceptCharm: shouldAcceptCharm,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to leave token");
      }

      if (data.visit?.uri) {
        setVisitUri(data.visit.uri);
      }
      setVisited(true);
      setTokenText("");
      setTokenLink("");
      setTokenImage(null);
      setImageAlt("");
      setUploadResetKey((k) => k + 1);
      setTokenNotice("Your token has been placed.");

      if (data.charmGranted) {
        setCharmGranted(data.charmGranted);
        setCarriedCharmCairn(cairnUri);
        setAcceptReplacementCharm(false);
      }

      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmittingToken(false);
    }
  };

  const busy = visiting || submittingToken;
  const fixedSymbolDisplay = getSymbolDisplay(defaultSymbol);

  return (
    <div className={styles.card}>
      {/* Quiet Visit row */}
      <div className={styles.visitRow}>
        <div className={styles.visitStatus}>
          <p className={styles.visitLabel}>
            {visited ? "You have visited this cairn." : "Mark your arrival"}
          </p>
          <p className={styles.visitHint}>
            {visited
              ? "Recorded in your ATProto repository."
              : "Leaving a token also marks your visit."}
          </p>
        </div>

        {visited ? (
          <span className={styles.visitedBadge} aria-live="polite">
            Visited ✓
          </span>
        ) : (
          <Button
            type="button"
            variant="secondary"
            onClick={handleMarkVisit}
            disabled={busy}
          >
            {visiting ? "Marking..." : "Mark visit"}
          </Button>
        )}
      </div>

      {/* Explicit charm replacement opt-in when carrying another cairn's charm */}
      {hasDifferentCharm && (
        <div className={styles.charmOptIn}>
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              className={styles.checkbox}
              checked={acceptReplacementCharm}
              onChange={(e) => setAcceptReplacementCharm(e.target.checked)}
              disabled={busy}
            />
            <span>
              Accept this cairn&apos;s charm (archives your current charm)
            </span>
          </label>
          {currentCharm && (
            <p className={styles.currentCharmNote}>
              Carrying: {currentCharm.value.content?.symbol || "✦"}{" "}
              {currentCharm.value.content?.text || "a charm"}
            </p>
          )}
        </div>
      )}

      {/* Calm inline charm banner when granted */}
      {charmGranted && (
        <div className={styles.charmBanner} role="status" aria-live="polite">
          <span className={styles.charmBannerIcon}>
            {charmGranted.symbol || charmConfig?.symbol || "✦"}
          </span>
          <div className={styles.charmBannerBody}>
            <p className={styles.charmBannerLabel}>Charm received</p>
            <p className={styles.charmBannerText}>
              {charmGranted.text ||
                charmConfig?.text ||
                "You now carry this cairn's charm."}
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className={styles.error} role="alert">
          {error}
        </div>
      )}

      {tokenNotice && (
        <div className={styles.notice} role="status" aria-live="polite">
          {tokenNotice}
        </div>
      )}

      {/* Inline Leave a token composer */}
      <form onSubmit={handleLeaveToken} className={styles.composer}>
        <div className={styles.composerHeader}>
          <h2 className={styles.composerTitle}>Leave a token</h2>
          {tokenConfig?.prompt && (
            <p className={styles.composerPrompt}>{tokenConfig.prompt}</p>
          )}
        </div>

        {/* Symbol picker */}
        {visitorChoosesSymbol ? (
          <div className={styles.fieldGroup}>
            <span className={styles.fieldLabel}>Symbol</span>
            <div
              className={styles.symbolGrid}
              role="radiogroup"
              aria-label="Token symbol"
            >
              {SYMBOL_OPTIONS.map((option) => {
                const isSelected = selectedSymbol === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={busy}
                    onClick={() => setSelectedSymbol(option.value)}
                    className={`${styles.symbolOption}${isSelected ? ` ${styles.symbolOptionSelected}` : ""}`}
                  >
                    <span aria-hidden="true">{option.icon}</span>
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <p className={styles.fixedSymbol}>
            Token symbol: {fixedSymbolDisplay.icon} {fixedSymbolDisplay.label}
          </p>
        )}

        {/* Text input */}
        {allowText && (
          <TextArea
            label="Note (optional)"
            value={tokenText}
            onChange={(e) => setTokenText(e.target.value)}
            placeholder={tokenConfig?.prompt || "Leave a quiet note..."}
            rows={3}
            maxLength={1000}
            disabled={busy}
          />
        )}

        {/* Optional image upload */}
        {allowImage && (
          <div className={styles.fieldGroup}>
            <span className={styles.fieldLabel}>Image (optional)</span>
            <ImageUpload
              key={uploadResetKey}
              currentBlob={tokenImage}
              onUpload={(blob) => {
                setTokenImage(blob);
                setError(null);
              }}
              onRemove={() => {
                setTokenImage(null);
                setImageAlt("");
              }}
              disabled={busy}
            />
            {tokenImage && (
              <Input
                label="Image description (optional)"
                value={imageAlt}
                onChange={(e) => setImageAlt(e.target.value)}
                placeholder="Describe this image for visitors..."
                maxLength={300}
                disabled={busy}
              />
            )}
          </div>
        )}

        {/* Optional HTTPS link */}
        {allowLink && (
          <Input
            label="Link (optional)"
            type="url"
            value={tokenLink}
            onChange={(e) => setTokenLink(e.target.value)}
            placeholder="https://..."
            disabled={busy}
          />
        )}

        <div className={styles.composerActions}>
          <Button type="submit" disabled={busy}>
            {submittingToken ? "Leaving token..." : "Leave a token"}
          </Button>
          <span className={styles.visitHint}>
            Stored in your ATProto repo
          </span>
        </div>
      </form>
    </div>
  );
}
