import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession, getCairnAgent } from "@/lib/session";
import { resolveDidToHandle } from "@/lib/pds";
import { NavBar } from "@/components/ui/NavBar";
import { BottomNav } from "@/components/ui/BottomNav";
import { Button } from "@/components/ui/Button";
import { Tag } from "@/components/ui/Tag";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Journal | Cairn",
  description: "Your visits, tokens, and blessings",
};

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

  const [blessing, history, cairns, visits, tokens] = await Promise.all([
    cairnAgent?.getBlessing().catch(() => null) ?? null,
    cairnAgent
      ?.getBlessingHistory({ limit: 5 })
      .catch(() => ({ records: [] })) ?? { records: [] },
    cairnAgent
      ?.listCairns(session.did, { limit: 20 })
      .catch(() => ({ records: [] })) ?? { records: [] },
    cairnAgent?.getVisits({ limit: 10 }).catch(() => ({ records: [] })) ?? {
      records: [],
    },
    cairnAgent?.getTokens({ limit: 10 }).catch(() => ({ records: [] })) ?? {
      records: [],
    },
  ]);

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

        {/* Current blessing */}
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Current Blessing</h2>
          {blessing ? (
            <div className={styles.blessingCard}>
              <span className={styles.blessingSymbol}>
                {blessing.value.content?.symbol || "✦"}
              </span>
              <div>
                <p className={styles.blessingText}>
                  {blessing.value.content?.text || "A blessing"}
                </p>
                <p className="meta">
                  Received{" "}
                  {new Date(blessing.value.receivedAt).toLocaleDateString()}
                </p>
              </div>
            </div>
          ) : (
            <p className={styles.empty}>
              No blessing yet. Visit a cairn to receive one.
            </p>
          )}
        </section>

        {/* Cairns you've planted */}
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Cairns You&apos;ve Planted</h2>
            <Link href="/plant">
              <Button variant="secondary">Plant a cairn</Button>
            </Link>
          </div>
          {cairns.records.length > 0 ? (
            <div className={styles.list}>
              {cairns.records.map((record) => (
                <Link
                  key={record.uri}
                  href={`/c/${userIdentifier}/${record.value.name}`}
                  className={styles.listItem}
                >
                  <div>
                    <p className={styles.itemTitle}>{record.value.title}</p>
                    <p className="meta">/{record.value.name}</p>
                  </div>
                  {record.value.tags && record.value.tags.length > 0 && (
                    <div className={styles.tags}>
                      {record.value.tags.slice(0, 3).map((tag) => (
                        <Tag key={tag}>{tag}</Tag>
                      ))}
                    </div>
                  )}
                </Link>
              ))}
            </div>
          ) : (
            <p className={styles.empty}>
              You haven&apos;t planted any cairns yet.
            </p>
          )}
        </section>

        {/* Recent visits */}
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Places You&apos;ve Visited</h2>
          {visits.records.length > 0 ? (
            <div className={styles.list}>
              {visits.records.map((record) => (
                <div key={record.uri} className={styles.listItem}>
                  <p className="meta">
                    {new Date(record.value.createdAt).toLocaleDateString()}
                  </p>
                  <p className={styles.visitUri}>{record.value.cairn}</p>
                </div>
              ))}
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
              {tokens.records.map((record) => (
                <div key={record.uri} className={styles.listItem}>
                  <p className="meta">
                    {new Date(record.value.createdAt).toLocaleDateString()}
                  </p>
                  {record.value.content &&
                    typeof record.value.content === "object" &&
                    "text" in record.value.content && (
                      <p>{String(record.value.content.text)}</p>
                    )}
                </div>
              ))}
            </div>
          ) : (
            <p className={styles.empty}>No tokens left yet.</p>
          )}
        </section>

        {/* Blessing history */}
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Blessing History</h2>
          {history.records.length > 0 ? (
            <div className={styles.list}>
              {history.records.map((record) => (
                <div key={record.uri} className={styles.historyItem}>
                  <span>{record.value.content?.symbol || "✦"}</span>
                  <span>{record.value.content?.text || "A blessing"}</span>
                  <span className="meta" style={{ marginLeft: "auto" }}>
                    {new Date(record.value.receivedAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className={styles.empty}>
              Your blessing history will appear here.
            </p>
          )}
        </section>
      </main>

      <BottomNav />
    </div>
  );
}
