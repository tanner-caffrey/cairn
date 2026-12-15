"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getBlobUrl, getCidFromBlobRef } from "@cairn-garden/sdk";
import type { ResolvedToken } from "@/lib/discovery";
import { Button } from "@/components/ui/Button";
import styles from "./moderation-panel.module.css";

type TabKey = "pending" | "shown" | "hidden";

interface ModerationPanelProps {
  cairnUri: string;
  moderationMode: "review" | "open";
  pending: ResolvedToken[];
  shown: ResolvedToken[];
  hidden: ResolvedToken[];
}

const SYMBOL_META: Record<string, { icon: string; label: string }> = {
  stone: { icon: "●", label: "Stone" },
  flower: { icon: "✿", label: "Flower" },
  candle: { icon: "◉", label: "Candle" },
  leaf: { icon: "❧", label: "Leaf" },
};

function formatSymbol(symbol: string): { icon: string; label: string } {
  const key = symbol.toLowerCase();
  if (key in SYMBOL_META) {
    return SYMBOL_META[key];
  }
  return {
    icon: "✦",
    label: symbol.charAt(0).toUpperCase() + symbol.slice(1),
  };
}

function getSafeHttpsUrl(raw: unknown): { href: string; domain: string } | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    return {
      href: parsed.toString(),
      domain: parsed.hostname.replace(/^www\./, ""),
    };
  } catch {
    return null;
  }
}

function parseTokenContent(content: Record<string, unknown> | undefined) {
  if (!content || typeof content !== "object") {
    return {
      symbol: formatSymbol("stone"),
      text: null as string | null,
      imageCid: null as string | null,
      imageAlt: "Token image",
      link: null as { href: string; domain: string } | null,
    };
  }

  const rawSymbol =
    typeof content.symbol === "string" && content.symbol.trim()
      ? content.symbol.trim()
      : null;

  const rawText =
    typeof content.text === "string" && content.text.trim()
      ? content.text.trim()
      : null;

  const rawBlob = content.image ?? content.blob;
  const imageCid = rawBlob ? getCidFromBlobRef(rawBlob) ?? null : null;
  const imageAlt =
    typeof content.alt === "string" && content.alt.trim()
      ? content.alt.trim()
      : "Token image";

  const link = getSafeHttpsUrl(content.url ?? content.uri ?? content.href);
  const hasAny = Boolean(rawSymbol || rawText || imageCid || link);

  return {
    symbol: rawSymbol
      ? formatSymbol(rawSymbol)
      : !hasAny
        ? formatSymbol("stone")
        : null,
    text: rawText,
    imageCid,
    imageAlt,
    link,
  };
}

export function ModerationPanel({
  cairnUri,
  moderationMode,
  pending,
  shown,
  hidden,
}: ModerationPanelProps) {
  const [activeTab, setActiveTab] = useState<TabKey>(
    pending.length > 0 || moderationMode === "review" ? "pending" : "shown"
  );
  const [overrides, setOverrides] = useState<
    Record<string, "shown" | "hidden">
  >({});
  const [busyUri, setBusyUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  // Deduplicate and apply optimistic/completed status overrides
  const allTokensMap = new Map<string, ResolvedToken>();
  for (const token of [...pending, ...shown, ...hidden]) {
    if (!allTokensMap.has(token.uri)) {
      const override = overrides[token.uri];
      allTokensMap.set(
        token.uri,
        override ? { ...token, status: override } : token
      );
    }
  }
  const allTokens = Array.from(allTokensMap.values());

  const buckets: Record<TabKey, ResolvedToken[]> = {
    pending: allTokens.filter((t) => t.status === "pending"),
    shown: allTokens.filter((t) => t.status === "shown"),
    hidden: allTokens.filter((t) => t.status === "hidden"),
  };

  const handleModerate = async (
    tokenUri: string,
    status: "shown" | "hidden"
  ) => {
    setBusyUri(tokenUri);
    setError(null);

    try {
      const res = await fetch("/api/cairns/moderate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cairnUri, tokenUri, status }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to update token status");
      }

      setOverrides((prev) => ({ ...prev, [tokenUri]: status }));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Moderation update failed");
    } finally {
      setBusyUri(null);
    }
  };

  const currentList = buckets[activeTab];

  return (
    <section className={styles.panel} aria-label="Token moderation">
      <div className={styles.header}>
        <h2 className={styles.title}>Moderation</h2>
        <span className={styles.modeBadge}>
          Mode: {moderationMode === "review" ? "Review before showing" : "Open"}
        </span>
      </div>

      <div className={styles.tabs} role="tablist" aria-label="Token status">
        {(["pending", "shown", "hidden"] as const).map((tab) => {
          const label =
            tab === "pending"
              ? `Pending (${buckets.pending.length})`
              : tab === "shown"
                ? `Shown (${buckets.shown.length})`
                : `Hidden (${buckets.hidden.length})`;
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab)}
              className={`${styles.tab}${isActive ? ` ${styles.tabActive}` : ""}`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {error && <div className={styles.error}>{error}</div>}

      {currentList.length === 0 ? (
        <p className={styles.empty}>
          {activeTab === "pending"
            ? "No tokens awaiting review."
            : activeTab === "shown"
              ? "No tokens currently shown."
              : "No hidden tokens."}
        </p>
      ) : (
        <div className={styles.list}>
          {currentList.map((token) => {
            const parsed = parseTokenContent(token.value.content);
            const isBusy = busyUri === token.uri;
            const dateLabel = new Date(
              token.value.createdAt
            ).toLocaleDateString();

            return (
              <div key={token.uri} className={styles.item}>
                <div className={styles.itemMeta}>
                  <span>@{token.authorHandle}</span>
                  <span>{dateLabel}</span>
                </div>

                <div className={styles.content}>
                  {parsed.symbol && (
                    <span className={styles.symbol}>
                      <span aria-hidden="true">{parsed.symbol.icon}</span>
                      <span>{parsed.symbol.label}</span>
                    </span>
                  )}
                  {parsed.text && <p className={styles.text}>{parsed.text}</p>}
                  {parsed.imageCid && (
                    <img
                      src={getBlobUrl(token.authorDid, parsed.imageCid, {
                        useProxy: true,
                      })}
                      alt={parsed.imageAlt}
                      className={styles.image}
                    />
                  )}
                  {parsed.link && (
                    <a
                      href={parsed.link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.link}
                    >
                      {parsed.link.href} ↗
                    </a>
                  )}
                </div>

                <div className={styles.actions}>
                  {token.status !== "shown" && (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={isBusy}
                      onClick={() => handleModerate(token.uri, "shown")}
                    >
                      {isBusy ? "Saving..." : "Approve"}
                    </Button>
                  )}
                  {token.status !== "hidden" && (
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={isBusy}
                      onClick={() => handleModerate(token.uri, "hidden")}
                    >
                      {isBusy ? "Saving..." : "Hide"}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
