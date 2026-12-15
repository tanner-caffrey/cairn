import Link from "next/link";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { CairnAgent, getBlobUrl, getCidFromBlobRef } from "@cairn-garden/sdk";
import { VisitFlow } from "./visit-flow";
import { ModerationPanel } from "./moderation-panel";
import { getSession, getCairnAgent } from "@/lib/session";
import { getAgentForHandle, resolveDidToHandle } from "@/lib/pds";
import { getThemeStyles } from "@/lib/themes";
import { getCairnTokens, getCairnVisitCount } from "@/lib/discovery";
import { getPassiveViewCount, recordPassiveView } from "@/lib/counts";
import { NavBar } from "@/components/ui/NavBar";
import { Tag } from "@/components/ui/Tag";
import { Button } from "@/components/ui/Button";
import { isMockMode, resolveMockHandleToDid } from "@/lib/mock-data";
import { getMockCairnAgent } from "@/lib/mock-agent";
import styles from "./page.module.css";

interface Props {
  params: Promise<{
    handle: string;
    cairn: string;
  }>;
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

function getSafeHttpsUrl(raw: unknown): { href: string; label: string } | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.replace(/^www\./, "");
    const path = parsed.pathname === "/" ? "" : parsed.pathname;
    const label = `${host}${path}`.slice(0, 80);
    return { href: parsed.toString(), label };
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
      link: null as { href: string; label: string } | null,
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
  const linkTitle =
    typeof content.title === "string" && content.title.trim()
      ? content.title.trim()
      : null;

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
    link: link ? { href: link.href, label: linkTitle || link.label } : null,
  };
}

async function getCairn(handle: string, cairnName: string) {
  if (isMockMode() && resolveMockHandleToDid(handle)) {
    const mockAgent = getMockCairnAgent();
    return mockAgent.getCairn(handle, cairnName);
  }

  const agent = await getAgentForHandle(handle);
  if (!agent) {
    return null;
  }

  const cairnAgent = new CairnAgent({ agent });
  try {
    return await cairnAgent.getCairn(handle, cairnName);
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle, cairn: cairnName } = await params;
  const decodedHandle = decodeURIComponent(handle);
  const decodedCairnName = decodeURIComponent(cairnName);

  const cairn = await getCairn(decodedHandle, decodedCairnName);

  if (!cairn) {
    return {
      title: "Cairn Not Found",
      description: "This cairn does not exist.",
    };
  }

  const { value } = cairn;
  const creatorDid = cairn.uri.split("/")[2];

  const imageCid = value.imagery ? getCidFromBlobRef(value.imagery) : undefined;
  let imageUrl: string;
  if (imageCid) {
    imageUrl = getBlobUrl(creatorDid, imageCid, { useProxy: true });
  } else {
    const ogParams = new URLSearchParams();
    ogParams.set("title", value.title);
    ogParams.set("creator", decodedHandle);
    if (value.description) {
      ogParams.set("description", value.description.slice(0, 140));
    }
    if (value.theme?.preset) {
      ogParams.set("preset", value.theme.preset);
    }
    if (value.theme?.backgroundColor) {
      ogParams.set("bg", value.theme.backgroundColor);
    }
    if (value.theme?.textColor) {
      ogParams.set("text", value.theme.textColor);
    }
    if (value.theme?.accentColor) {
      ogParams.set("accent", value.theme.accentColor);
    }
    if (value.theme?.fontFamily) {
      ogParams.set("font", value.theme.fontFamily);
    }
    imageUrl = `/api/og?${ogParams.toString()}`;
  }

  const title = value.title;
  const description = value.description
    ? value.description.slice(0, 200)
    : `A cairn by @${decodedHandle}`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: `https://cairn.garden/c/${encodeURIComponent(decodedHandle)}/${encodeURIComponent(decodedCairnName)}`,
      siteName: "Cairn",
      images: [
        {
          url: imageUrl,
          width: 1200,
          height: 630,
          alt: value.imageAlt || value.title,
        },
      ],
      locale: "en_US",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [imageUrl],
    },
  };
}

export default async function CairnPage({ params }: Props) {
  const { handle, cairn: cairnName } = await params;
  const decodedHandle = decodeURIComponent(handle);
  const decodedCairnName = decodeURIComponent(cairnName);

  if (decodedHandle.startsWith("did:")) {
    const resolvedHandle = await resolveDidToHandle(decodedHandle);
    if (resolvedHandle) {
      redirect(
        `/c/${encodeURIComponent(resolvedHandle)}/${encodeURIComponent(decodedCairnName)}`
      );
    }
  }

  const [cairn, session, reqHeaders] = await Promise.all([
    getCairn(decodedHandle, decodedCairnName),
    getSession(),
    headers(),
  ]);

  if (!cairn) {
    notFound();
  }

  const { value } = cairn;
  const creatorDid = cairn.uri.split("/")[2];
  const isCreator = session?.did === creatorDid;
  const moderationMode: "review" | "open" =
    value.moderation?.mode === "open" ? "open" : "review";
  const showShareLink = value.visibility !== "unlisted" || isCreator;
  const themeStyles = getThemeStyles(value.theme);

  const forwardedFor = reqHeaders.get("x-forwarded-for");
  const clientIp =
    forwardedFor?.split(",")[0]?.trim() ||
    reqHeaders.get("x-real-ip")?.trim() ||
    "anonymous";
  const viewerKey = session?.did ?? clientIp;

  await recordPassiveView(cairn.uri, viewerKey).catch(() => false);

  const cairnAgent = session ? await getCairnAgent() : null;

  const [visitCount, tokensResult, viewCount, currentCharm, userVisits] =
    await Promise.all([
      getCairnVisitCount(cairn.uri).catch(() => 0),
      getCairnTokens(cairn.uri, creatorDid, moderationMode, session?.did).catch(
        () => ({
          visible: [],
          pending: [],
          shown: [],
          hidden: [],
          visibleCount: 0,
        })
      ),
      isCreator ? getPassiveViewCount(cairn.uri).catch(() => 0) : Promise.resolve(0),
      cairnAgent?.getCharm().catch(() => null) ?? Promise.resolve(null),
      cairnAgent
        ?.getVisits({ limit: 100 })
        .catch(() => ({ records: [] })) ?? Promise.resolve({ records: [] }),
    ]);

  const existingVisit = userVisits.records.find(
    (visit) => visit.value.cairn === cairn.uri
  );
  const hasVisited = Boolean(existingVisit);

  const encodedHandle = encodeURIComponent(decodedHandle);
  const encodedCairnName = encodeURIComponent(decodedCairnName);
  const qrHref = `/c/${encodedHandle}/${encodedCairnName}/qr`;
  const settingsHref = `/c/${encodedHandle}/${encodedCairnName}/settings`;

  const navRight =
    showShareLink || isCreator ? (
      <div className={styles.navActions}>
        {showShareLink && (
          <Link href={qrHref}>
            <Button variant="ghost">Share / QR</Button>
          </Link>
        )}
        {isCreator && (
          <Link href={settingsHref}>
            <Button variant="ghost">Settings</Button>
          </Link>
        )}
      </div>
    ) : undefined;

  const imageryCid = value.imagery ? getCidFromBlobRef(value.imagery) : undefined;

  return (
    <div className="page cairn-themed" style={themeStyles}>
      <NavBar adaptive right={navRight} />

      <main className="page-content">
        <article className={styles.cairn}>
          {/* Header */}
          <header className={styles.header}>
            <h1 className={styles.title}>{value.title}</h1>
            <div className={styles.metaRow}>
              <p className={styles.creator}>by @{decodedHandle}</p>
              <p className={styles.counts}>
                {visitCount} {visitCount === 1 ? "visit" : "visits"} ·{" "}
                {tokensResult.visibleCount}{" "}
                {tokensResult.visibleCount === 1 ? "token" : "tokens"}
                {isCreator && (
                  <>
                    {" "}
                    · {viewCount} {viewCount === 1 ? "view" : "views"}
                  </>
                )}
              </p>
            </div>
          </header>

          {/* Imagery */}
          {imageryCid && (
            <div className={styles.imagery}>
              <img
                src={getBlobUrl(creatorDid, imageryCid, { useProxy: true })}
                alt={value.imageAlt || value.title}
                className={styles.image}
              />
            </div>
          )}

          {/* Description */}
          {value.description && (
            <p className={styles.description}>{value.description}</p>
          )}

          {/* Tags */}
          {value.tags && value.tags.length > 0 && (
            <div className={styles.tags}>
              {value.tags.map((tag) => (
                <Tag key={tag}>{tag}</Tag>
              ))}
            </div>
          )}

          {/* Charm info */}
          {value.charmConfig?.enabled && (
            <div className={styles.charmInfo}>
              <span className={styles.charmSymbol}>
                {value.charmConfig.symbol || "✦"}
              </span>
              <div>
                <p className={styles.charmLabel}>Charm available</p>
                {value.charmConfig.text && (
                  <p className={styles.charmText}>{value.charmConfig.text}</p>
                )}
              </div>
            </div>
          )}

          {/* Unified single-panel Visit/Token interaction card */}
          <div className={styles.interactionArea}>
            <VisitFlow
              cairnUri={cairn.uri}
              charmConfig={value.charmConfig}
              tokenConfig={value.tokenConfig}
              isLoggedIn={!!session}
              hasVisited={hasVisited}
              initialVisitUri={existingVisit?.uri ?? null}
              currentCharm={currentCharm}
            />
          </div>

          {/* Visible Tokens list */}
          <section className={styles.tokensSection} aria-label="Tokens left here">
            <h2 className={styles.sectionHeading}>
              Tokens
              {tokensResult.visibleCount > 0
                ? ` (${tokensResult.visibleCount})`
                : ""}
            </h2>

            {tokensResult.visible.length > 0 ? (
              <div className={styles.tokenList}>
                {tokensResult.visible.map((token) => {
                  const parsed = parseTokenContent(token.value.content);
                  const dateLabel = new Date(
                    token.value.createdAt
                  ).toLocaleDateString();

                  return (
                    <div key={token.uri} className={styles.tokenCard}>
                      <div className={styles.tokenHeader}>
                        <div className={styles.tokenAuthorRow}>
                          {parsed.symbol && (
                            <span className={styles.tokenSymbol}>
                              <span aria-hidden="true">
                                {parsed.symbol.icon}
                              </span>
                              <span>{parsed.symbol.label}</span>
                            </span>
                          )}
                          <span className={styles.tokenMeta}>
                            @{token.authorHandle} · {dateLabel}
                          </span>
                        </div>
                        {token.isOwnPending && (
                          <span className={styles.pendingBadge}>
                            Awaiting review
                          </span>
                        )}
                      </div>

                      {parsed.text && (
                        <p className={styles.tokenText}>{parsed.text}</p>
                      )}

                      {parsed.imageCid && (
                        <img
                          src={getBlobUrl(token.authorDid, parsed.imageCid, {
                            useProxy: true,
                          })}
                          alt={parsed.imageAlt}
                          className={styles.tokenImage}
                        />
                      )}

                      {parsed.link && (
                        <a
                          href={parsed.link.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.tokenLink}
                        >
                          {parsed.link.label} ↗
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className={styles.emptyTokens}>
                {moderationMode === "review"
                  ? "No tokens shown yet."
                  : "No tokens left here yet."}
              </p>
            )}
          </section>

          {/* Creator inline token moderation panel */}
          {isCreator && (
            <ModerationPanel
              cairnUri={cairn.uri}
              moderationMode={moderationMode}
              pending={tokensResult.pending}
              shown={tokensResult.shown}
              hidden={tokensResult.hidden}
            />
          )}

          {/* Share / QR and Creator links */}
          {(showShareLink || isCreator) && (
            <div className={styles.footerLinks}>
              {showShareLink && (
                <Link href={qrHref}>
                  <Button variant="secondary">Share / QR</Button>
                </Link>
              )}
              {isCreator && (
                <Link href={settingsHref}>
                  <Button variant="secondary">Settings</Button>
                </Link>
              )}
            </div>
          )}
        </article>
      </main>
    </div>
  );
}
