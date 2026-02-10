import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { CairnAgent, type VisitorRecord, getBlobUrl, getCidFromBlobRef } from "@cairn-garden/sdk";
import { InteractionForm } from "./interaction-form";
import { getSession, getCairnAgent } from "@/lib/session";
import { getAgentForHandle, resolveDidToHandle } from "@/lib/pds";
import { getThemeStyles } from "@/lib/themes";
import { ActionBar, Card } from "@/components/srcl";
import { isMockMode, MOCK_USER } from "@/lib/mock-data";
import { getMockCairnAgent } from "@/lib/mock-agent";

interface Props {
  params: Promise<{
    handle: string;
    cairn: string;
  }>;
}

async function getCairn(handle: string, cairnName: string) {
  // Check if this is a mock user request
  if (isMockMode() && (handle === MOCK_USER.handle || handle === MOCK_USER.did)) {
    const mockAgent = getMockCairnAgent();
    return mockAgent.getCairn(handle, cairnName);
  }

  const agent = await getAgentForHandle(handle);
  if (!agent) {
    console.error("Failed to resolve PDS for:", handle);
    return null;
  }

  const cairnAgent = new CairnAgent({ agent });

  try {
    const cairn = await cairnAgent.getCairn(handle, cairnName);
    return cairn;
  } catch (error) {
    console.error("Failed to fetch cairn:", error);
    return null;
  }
}

async function getVisitors(cairnUri: string): Promise<VisitorRecord[]> {
  const cairnAgent = await getCairnAgent();
  if (!cairnAgent) return [];

  try {
    const result = await cairnAgent.getVisitors(cairnUri);

    // Resolve current handles for all visitors with DIDs
    const visitorsWithResolvedHandles = await Promise.all(
      result.records.map(async (visitor) => {
        if (visitor.value.visitor?.did) {
          const currentHandle = await resolveDidToHandle(visitor.value.visitor.did);
          if (currentHandle) {
            return {
              ...visitor,
              value: {
                ...visitor.value,
                visitor: {
                  ...visitor.value.visitor,
                  handle: currentHandle,
                },
              },
            };
          }
        }
        return visitor;
      })
    );

    return visitorsWithResolvedHandles;
  } catch (error) {
    console.error("Failed to fetch visitors:", error);
    return [];
  }
}

const CAIRN_SYMBOLS: Record<string, string> = {
  prayer: "🙏",
  memorial: "🕯️",
  offering: "🌿",
  witness: "👁️",
};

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
  const imageUrl = imageCid
    ? getBlobUrl(creatorDid, imageCid, { useProxy: true })
    : `/api/og?title=${encodeURIComponent(value.title)}&type=${encodeURIComponent(value.type)}&creator=${encodeURIComponent(decodedHandle)}`;

  const title = value.title;
  const description = value.description
    ? value.description.slice(0, 200)
    : `A ${value.type} cairn by @${decodedHandle}`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: `https://cairn.garden/c/${decodedHandle}/${decodedCairnName}`,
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
      redirect(`/c/${encodeURIComponent(resolvedHandle)}/${encodeURIComponent(decodedCairnName)}`);
    }
  }

  const [cairn, session] = await Promise.all([
    getCairn(decodedHandle, decodedCairnName),
    getSession(),
  ]);

  const creatorDid = cairn?.uri.split("/")[2] || "";
  const isCreator = session?.did === creatorDid;
  const visitors = isCreator && cairn ? await getVisitors(cairn.uri) : [];

  if (!cairn) {
    notFound();
  }

  const { value } = cairn;
  const themeStyles = getThemeStyles(value.theme);

  return (
    <div className="page cairn-themed" style={themeStyles}>
      <ActionBar
        left={
          <Link href={session ? "/dashboard" : "/"} style={{ textDecoration: "none" }}>
            Cairn
          </Link>
        }
      />

      <main className="page-content">
        <div className="stack" style={{ gap: "var(--space-8)" }}>
          <Card title={value.type.toUpperCase()}>
            <div className="stack">
              <div className="row" style={{ gap: "var(--space-4)" }}>
                <span className="text-3xl">{CAIRN_SYMBOLS[value.type] || "🪨"}</span>
                <div>
                  <h1 className="text-xl" style={{ margin: 0 }}>{value.title}</h1>
                  <p className="text-xs text-muted" style={{ margin: 0 }}>
                    by {decodedHandle}
                  </p>
                </div>
              </div>

              {value.description && (
                <p className="text-muted">{value.description}</p>
              )}

              {value.imagery && getCidFromBlobRef(value.imagery) && (
                <div style={{ marginTop: "var(--space-4)" }}>
                  <img
                    src={getBlobUrl(creatorDid, getCidFromBlobRef(value.imagery)!, { useProxy: true })}
                    alt={value.imageAlt || value.title}
                    style={{
                      maxWidth: "100%",
                      height: "auto",
                      display: "block",
                    }}
                  />
                </div>
              )}

              {value.blessing?.enabled && (
                <div
                  style={{
                    padding: "var(--space-3)",
                    border: "1px solid var(--color-border)",
                    marginTop: "var(--space-4)",
                  }}
                >
                  <div className="row" style={{ gap: "var(--space-3)" }}>
                    <span className="text-2xl">{value.blessing.symbol || "✨"}</span>
                    <div>
                      <p className="text-xs uppercase text-muted" style={{ margin: 0 }}>
                        Blessing available
                      </p>
                      <p style={{ margin: 0 }}>{value.blessing.text}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </Card>

          <Card title="Leave your mark">
            <InteractionForm
              cairnUri={cairn.uri}
              cairnType={value.type}
              blessing={value.blessing}
              visitorTracking={value.visitorTracking}
            />
          </Card>

          {isCreator && (
            <Card title="Share" mode="left">
              <div className="stack" style={{ gap: "var(--space-4)" }}>
                {value.shortCode && (
                  <div className="stack">
                    <span className="text-xs text-muted uppercase">Short URL</span>
                    <div
                      style={{
                        padding: "var(--space-3)",
                        border: "1px solid var(--color-border)",
                        background: "var(--color-bg-secondary)",
                        fontFamily: "var(--font-family-mono)",
                        fontSize: "var(--text-sm)",
                      }}
                    >
                      cairn.garden/c/{value.shortCode}
                    </div>
                  </div>
                )}
                <div className="stack">
                  <span className="text-xs text-muted uppercase">QR Code</span>
                  <Link
                    href={`/c/${decodedHandle}/${decodedCairnName}/qr`}
                    style={{
                      padding: "var(--space-3)",
                      border: "1px solid var(--color-border)",
                      textAlign: "center",
                    }}
                  >
                    Generate QR Code
                  </Link>
                  <p className="text-xs text-muted">
                    Print a QR code to link to this cairn.
                  </p>
                </div>
                <div className="stack">
                  <span className="text-xs text-muted uppercase">Settings</span>
                  <Link
                    href={`/c/${decodedHandle}/${decodedCairnName}/settings`}
                    style={{
                      padding: "var(--space-3)",
                      border: "1px solid var(--color-border)",
                      textAlign: "center",
                    }}
                  >
                    Configure Cairn
                  </Link>
                  <p className="text-xs text-muted">
                    Edit title, tracking, and blessing settings.
                  </p>
                </div>
              </div>
            </Card>
          )}

          {isCreator && (
            <Card title="Visitors" mode="left">
              <div className="stack">
                <span className="text-xs text-muted uppercase">Creator only</span>
                {visitors.length > 0 ? (
                  <div className="stack" style={{ gap: "var(--space-2)" }}>
                    {visitors.map((visitor) => (
                      <div
                        key={visitor.uri}
                        style={{
                          padding: "var(--space-2)",
                          borderBottom: "1px solid var(--color-border-muted)",
                        }}
                      >
                        <div className="row-between">
                          <span>
                            {visitor.value.visitor?.handle || visitor.value.visitor?.did || "Anonymous"}
                          </span>
                          <span className="text-xs text-muted">
                            {new Date(visitor.value.visitedAt).toLocaleDateString()}
                          </span>
                        </div>
                        {visitor.value.contentPreview && (
                          <p className="text-sm text-muted">{visitor.value.contentPreview}</p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : value.visitorTracking?.enabled ? (
                  <p className="text-muted">
                    No visitors yet. Visitors will appear here after they interact.
                  </p>
                ) : (
                  <p className="text-muted">
                    Visitor tracking is disabled for this cairn.
                  </p>
                )}
              </div>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}
