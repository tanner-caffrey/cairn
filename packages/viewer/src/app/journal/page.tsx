import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getBlobUrl, getCidFromBlobRef } from "@cairn-garden/sdk";
import { getSession, getCairnAgent } from "@/lib/session";
import { resolveDidToHandle } from "@/lib/pds";
import {
  resolveCairnSummary,
  getPendingTokenCount,
  type CairnSummary,
} from "@/lib/discovery";
import { getPassiveViewCount } from "@/lib/counts";
import { NavBar } from "@/components/ui/NavBar";
import { BottomNav } from "@/components/ui/BottomNav";
import { Button } from "@/components/ui/Button";
import { Tag } from "@/components/ui/Tag";
import { SetDownCharmButton } from "./set-down-charm-button";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Journal | Cairn",
  description: "Your visits, tokens, and charms",
};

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

interface ParsedTokenContent {
  symbol: { icon: string; label: string } | null;
  text: string | null;
  imageCid: string | null;
  imageAlt: string;
  link: { href: string; domain: string } | null;
}

function parseTokenContent(content: Record<string, unknown> | undefined): ParsedTokenContent {
  if (!content || typeof content !== "object") {
    return {
      symbol: formatSymbol("stone"),
      text: null,
      imageCid: null,
      imageAlt: "Token image",
      link: null,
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
    symbol: rawSymbol ? formatSymbol(rawSymbol) : !hasAny ? formatSymbol("stone") : null,
    text: rawText,
    imageCid,
    imageAlt,
    link,
  };
}

function getCairnHref(summary: CairnSummary): string {
  return `/c/${encodeURIComponent(summary.handle)}/${encodeURIComponent(summary.name)}`;
}

function formatFallbackUri(uri: string): string {
  const parts = uri.split("/");
  return parts[parts.length - 1] || uri;
}

export default async function JournalPage() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  const isMock = "isMock" in session && session.isMock;

  let userHandle: string | null = null;
  if (isMock && "handle" in session) {
    userHandle = session.handle;
  } else {
    userHandle = await resolveDidToHandle(session.did);
  }

  const userIdentifier = userHandle || session.did;

  const cairnAgent = await getCairnAgent();

  const [charm, history, cairns, visits, tokens] = await Promise.all([
    cairnAgent?.getCharm().catch(() => null) ?? null,
    cairnAgent
      ?.getCharmHistory({ limit: 10 })
      .catch(() => ({ records: [] })) ?? { records: [] },
    cairnAgent
      ?.listCairns(session.did, { limit: 25 })
      .catch(() => ({ records: [] })) ?? { records: [] },
    cairnAgent?.getVisits({ limit: 15 }).catch(() => ({ records: [] })) ?? {
      records: [],
    },
    cairnAgent?.getTokens({ limit: 15 }).catch(() => ({ records: [] })) ?? {
      records: [],
    },
  ]);

  // Pre-seed own cairns, then resolve all external cairn URIs in parallel
  const summaryMap = new Map<string, CairnSummary | null>();
  for (const record of cairns.records) {
    summaryMap.set(record.uri, {
      uri: record.uri,
      did: session.did,
      handle: userIdentifier,
      name: record.value.name,
      title: record.value.title,
      description: record.value.description,
      tags: record.value.tags,
      visibility: record.value.visibility === "unlisted" ? "unlisted" : "public",
      createdAt: record.value.createdAt,
    });
  }

  const urisToResolve = new Set<string>();
  if (charm?.value.cairn && !summaryMap.has(charm.value.cairn)) {
    urisToResolve.add(charm.value.cairn);
  }
  for (const record of history.records) {
    if (record.value.cairn && !summaryMap.has(record.value.cairn)) {
      urisToResolve.add(record.value.cairn);
    }
  }
  for (const record of visits.records) {
    if (record.value.cairn && !summaryMap.has(record.value.cairn)) {
      urisToResolve.add(record.value.cairn);
    }
  }
  for (const record of tokens.records) {
    if (record.value.cairn && !summaryMap.has(record.value.cairn)) {
      urisToResolve.add(record.value.cairn);
    }
  }

  const [resolvedSummaries, raisedStats] = await Promise.all([
    Promise.all(
      Array.from(urisToResolve).map(async (uri) => {
        const summary = await resolveCairnSummary(uri).catch(() => null);
        return [uri, summary] as const;
      })
    ),
    Promise.all(
      cairns.records.map(async (record) => {
        const moderationMode =
          record.value.moderation?.mode === "open" ? "open" : "review";
        const [pendingCount, viewCount] = await Promise.all([
          getPendingTokenCount(record.uri, session.did, moderationMode).catch(
            () => 0
          ),
          getPassiveViewCount(record.uri).catch(() => 0),
        ]);
        return [record.uri, { pendingCount, viewCount }] as const;
      })
    ),
  ]);

  for (const [uri, summary] of resolvedSummaries) {
    summaryMap.set(uri, summary);
  }

  const statsByCairnUri = new Map(raisedStats);
  const currentCharmCairn = charm
    ? summaryMap.get(charm.value.cairn) ?? null
    : null;

  return (
    <div className="page">
      <NavBar
        showNav
        right={
          <div className={styles.navRight}>
            <span className={styles.handle}>
              @{userHandle || session.did.slice(0, 16)}
            </span>
            <form action="/api/auth/logout" method="POST">
              <Button variant="ghost" type="submit">
                Sign out
              </Button>
            </form>
          </div>
        }
      />

      <main className="page-content">
        <h1 className={styles.pageTitle}>Journal</h1>

        {/* Current charm */}
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Current Charm</h2>
          {charm ? (
            <div className={styles.charmCard}>
              <div className={styles.charmMain}>
                <span className={styles.charmSymbol}>
                  {charm.value.content?.symbol || "✦"}
                </span>
                <div className={styles.charmBody}>
                  <p className={styles.charmText}>
                    {charm.value.content?.text || "A charm"}
                  </p>
                  <div className={styles.charmMeta}>
                    <span className="meta">
                      Received{" "}
                      {new Date(charm.value.receivedAt).toLocaleDateString()}
                    </span>
                    {currentCharmCairn ? (
                      <span className="meta">
                        · from{" "}
                        <Link href={getCairnHref(currentCharmCairn)}>
                          {currentCharmCairn.title}
                        </Link>
                      </span>
                    ) : (
                      <span className="meta">
                        · {formatFallbackUri(charm.value.cairn)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <SetDownCharmButton />
            </div>
          ) : (
            <p className={styles.empty}>
              No charm yet. Visit a cairn to receive one.
            </p>
          )}
        </section>

        {/* Cairns you've raised */}
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Cairns You&apos;ve Raised</h2>
            <Link href="/raise">
              <Button variant="secondary">Raise a cairn</Button>
            </Link>
          </div>
          {cairns.records.length > 0 ? (
            <div className={styles.list}>
              {cairns.records.map((record) => {
                const stats = statsByCairnUri.get(record.uri) ?? {
                  pendingCount: 0,
                  viewCount: 0,
                };
                return (
                  <Link
                    key={record.uri}
                    href={`/c/${encodeURIComponent(userIdentifier)}/${encodeURIComponent(record.value.name)}`}
                    className={styles.listItem}
                  >
                    <div className={styles.listRow}>
                      <p className={styles.itemTitle}>{record.value.title}</p>
                      <div className={styles.itemMetaRow}>
                        {record.value.visibility === "unlisted" && (
                          <span className={styles.subtleBadge}>Unlisted</span>
                        )}
                        {stats.pendingCount > 0 && (
                          <span className={styles.pendingBadge}>
                            {stats.pendingCount} pending
                          </span>
                        )}
                      </div>
                    </div>
                    <div className={styles.itemMetaRow}>
                      <span className="meta">/{record.value.name}</span>
                      <span className="meta">
                        {stats.viewCount}{" "}
                        {stats.viewCount === 1 ? "view" : "views"}
                      </span>
                    </div>
                    {record.value.tags && record.value.tags.length > 0 && (
                      <div className={styles.tags}>
                        {record.value.tags.slice(0, 3).map((tag) => (
                          <Tag key={tag}>{tag}</Tag>
                        ))}
                      </div>
                    )}
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className={styles.empty}>
              You haven&apos;t raised any cairns yet.
            </p>
          )}
        </section>

        {/* Recent visits */}
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Places You&apos;ve Visited</h2>
          {visits.records.length > 0 ? (
            <div className={styles.list}>
              {visits.records.map((record) => {
                const summary = summaryMap.get(record.value.cairn) ?? null;
                const dateLabel = new Date(
                  record.value.createdAt
                ).toLocaleDateString();

                if (summary) {
                  return (
                    <Link
                      key={record.uri}
                      href={getCairnHref(summary)}
                      className={styles.listItem}
                    >
                      <div className={styles.listRow}>
                        <p className={styles.itemTitle}>{summary.title}</p>
                        <span className="meta">{dateLabel}</span>
                      </div>
                      <p className="meta">by @{summary.handle}</p>
                    </Link>
                  );
                }

                return (
                  <div key={record.uri} className={styles.listItem}>
                    <div className={styles.listRow}>
                      <p className={styles.visitUri}>
                        {formatFallbackUri(record.value.cairn)}
                      </p>
                      <span className="meta">{dateLabel}</span>
                    </div>
                    <p className={styles.visitUri}>{record.value.cairn}</p>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className={styles.empty}>No visits yet.</p>
          )}
        </section>

        {/* Tokens you've left */}
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Tokens You&apos;ve Left</h2>
          {tokens.records.length > 0 ? (
            <div className={styles.list}>
              {tokens.records.map((record) => {
                const summary = summaryMap.get(record.value.cairn) ?? null;
                const parsed = parseTokenContent(record.value.content);
                const dateLabel = new Date(
                  record.value.createdAt
                ).toLocaleDateString();

                return (
                  <div key={record.uri} className={styles.listItem}>
                    <div className={styles.tokenRow}>
                      <div className={styles.listRow}>
                        {summary ? (
                          <Link
                            href={getCairnHref(summary)}
                            className={styles.itemLink}
                          >
                            {summary.title}
                          </Link>
                        ) : (
                          <span className={styles.visitUri}>
                            {formatFallbackUri(record.value.cairn)}
                          </span>
                        )}
                        <span className="meta">{dateLabel}</span>
                      </div>

                      <div className={styles.tokenContentRow}>
                        {parsed.imageCid && (
                          <img
                            src={getBlobUrl(session.did, parsed.imageCid, {
                              useProxy: true,
                            })}
                            alt={parsed.imageAlt}
                            className={styles.tokenThumb}
                          />
                        )}
                        <div className={styles.tokenRow}>
                          {parsed.symbol && (
                            <span className={styles.tokenSymbolPill}>
                              <span aria-hidden="true">
                                {parsed.symbol.icon}
                              </span>
                              <span>{parsed.symbol.label}</span>
                            </span>
                          )}
                          {parsed.text && (
                            <p className={styles.tokenTextSnippet}>
                              {parsed.text}
                            </p>
                          )}
                          {parsed.link && (
                            <a
                              href={parsed.link.href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={styles.tokenLinkChip}
                            >
                              {parsed.link.domain} ↗
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className={styles.empty}>No tokens left yet.</p>
          )}
        </section>

        {/* Charm history */}
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Charm History</h2>
          {history.records.length > 0 ? (
            <div className={styles.list}>
              {history.records.map((record) => {
                const summary = summaryMap.get(record.value.cairn) ?? null;
                return (
                  <div key={record.uri} className={styles.historyItem}>
                    <span>{record.value.content?.symbol || "✦"}</span>
                    <div className={styles.historyBody}>
                      <span>{record.value.content?.text || "A charm"}</span>
                      {summary ? (
                        <span className="meta">
                          from{" "}
                          <Link href={getCairnHref(summary)}>
                            {summary.title}
                          </Link>
                        </span>
                      ) : (
                        <span className="meta">
                          {formatFallbackUri(record.value.cairn)}
                        </span>
                      )}
                    </div>
                    <span className={`meta ${styles.historyDate}`}>
                      {new Date(record.value.receivedAt).toLocaleDateString()}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className={styles.empty}>
              Your charm history will appear here.
            </p>
          )}
        </section>
      </main>

      <BottomNav />
    </div>
  );
}
