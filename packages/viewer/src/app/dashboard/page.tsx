import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession, getCairnAgent } from "@/lib/session";
import { resolveDidToHandle } from "@/lib/pds";
import { ActionBar, Button, Card } from "@/components/srcl";

export const metadata: Metadata = {
  title: "Dashboard | Cairn",
  description: "Manage your cairns and blessings",
};

const CAIRN_SYMBOLS: Record<string, string> = {
  prayer: "🙏",
  memorial: "🕯️",
  offering: "🌿",
  witness: "👁️",
};

export default async function DashboardPage() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  const isMock = "isMock" in session && session.isMock;

  // Resolve handle from DID for real sessions
  let userHandle: string | null = null;
  if (isMock && "handle" in session) {
    userHandle = session.handle;
  } else {
    userHandle = await resolveDidToHandle(session.did);
  }

  const userIdentifier = userHandle || session.did;
  const displayName = userHandle ? `@${userHandle}` : session.did;

  const cairnAgent = await getCairnAgent();

  const [blessing, history, cairns, interactions] = await Promise.all([
    cairnAgent?.getBlessing().catch(() => null) ?? null,
    cairnAgent?.getBlessingHistory({ limit: 5 }).catch(() => ({ records: [] })) ?? { records: [] },
    cairnAgent?.listCairns(session.did, { limit: 10 }).catch(() => ({ records: [] })) ?? { records: [] },
    cairnAgent?.getInteractions({ limit: 5 }).catch(() => ({ records: [] })) ?? { records: [] },
  ]);

  return (
    <div className="page">
      <ActionBar
        left={
          <Link href="/" style={{ textDecoration: "none" }}>
            Cairn
          </Link>
        }
        right={
          <div className="row">
            <span className="text-xs text-muted" style={{ maxWidth: "12rem", overflow: "hidden", textOverflow: "ellipsis" }}>
              {displayName}
            </span>
            <form action="/api/auth/logout" method="POST">
              <Button theme="SECONDARY" type="submit">
                Sign out
              </Button>
            </form>
          </div>
        }
      />

      <main className="page-content">
        <div className="stack" style={{ gap: "var(--space-8)" }}>
          <Card title="Your Blessing">
            {blessing ? (
              <div className="row" style={{ gap: "var(--space-4)" }}>
                <span className="text-2xl">{blessing.value.content?.symbol || "✨"}</span>
                <div>
                  <p>{blessing.value.content?.text || "A blessing"}</p>
                  <p className="text-xs text-muted">
                    Received {new Date(blessing.value.receivedAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-muted">No blessing yet. Visit a cairn to receive one.</p>
            )}
          </Card>

          <Card title="Blessing History">
            {history.records.length > 0 ? (
              <div className="stack" style={{ gap: "var(--space-2)" }}>
                {history.records.map((record) => (
                  <div
                    key={record.uri}
                    className="row"
                    style={{
                      padding: "var(--space-2)",
                      borderBottom: "1px solid var(--color-border-muted)",
                    }}
                  >
                    <span>{record.value.content?.symbol || "✨"}</span>
                    <span className="text-sm">{record.value.content?.text || "A blessing"}</span>
                    <span className="text-xs text-muted" style={{ marginLeft: "auto" }}>
                      {new Date(record.value.receivedAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted">Your blessing history will appear here.</p>
            )}
          </Card>

          <Card
            title="Your Cairns"
            mode="right"
          >
            <div className="stack">
              <div className="row-between">
                <span className="text-xs text-muted uppercase">
                  {cairns.records.length} cairn{cairns.records.length !== 1 ? "s" : ""}
                </span>
                <Link href="/cairns/new">
                  <Button>Create cairn</Button>
                </Link>
              </div>

              {cairns.records.length > 0 ? (
                <div className="stack" style={{ gap: "var(--space-2)", marginTop: "var(--space-4)" }}>
                  {cairns.records.map((record) => (
                    <div
                      key={record.uri}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "var(--space-3)",
                        padding: "var(--space-3)",
                        border: "1px solid var(--color-border-muted)",
                      }}
                    >
                      <Link
                        href={`/c/${userIdentifier}/${record.value.name}`}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "var(--space-3)",
                          flex: 1,
                          minWidth: 0,
                          textDecoration: "none",
                        }}
                      >
                        <span className="text-xl">{CAIRN_SYMBOLS[record.value.type] || "🪨"}</span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ margin: 0 }}>{record.value.title}</p>
                          <p className="text-xs text-muted" style={{ margin: 0 }}>
                            {record.value.type} · /{record.value.name}
                          </p>
                        </div>
                      </Link>
                      <Link
                        href={`/c/${userIdentifier}/${record.value.name}/settings`}
                        style={{
                          padding: "var(--space-2)",
                          color: "var(--color-text-muted)",
                          textDecoration: "none",
                        }}
                        title="Settings"
                      >
                        ⚙
                      </Link>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-muted" style={{ marginTop: "var(--space-4)" }}>
                  You haven&apos;t created any cairns yet.
                </p>
              )}
            </div>
          </Card>

          <Card title="Recent Visits">
            {interactions.records.length > 0 ? (
              <div className="stack" style={{ gap: "var(--space-2)" }}>
                {interactions.records.map((record) => (
                  <div
                    key={record.uri}
                    style={{
                      padding: "var(--space-2)",
                      borderBottom: "1px solid var(--color-border-muted)",
                    }}
                  >
                    <p className="text-xs text-muted">
                      {new Date(record.value.createdAt).toLocaleDateString()}
                    </p>
                    {record.value.content && typeof record.value.content === "object" && "text" in record.value.content && (
                      <p className="text-sm">{String(record.value.content.text)}</p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted">No visits yet. Find cairns to interact with.</p>
            )}
          </Card>
        </div>
      </main>
    </div>
  );
}
