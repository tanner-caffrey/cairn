import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { canRaiseCairn } from "@/lib/allowlist";
import { NavBar } from "@/components/ui/NavBar";
import { BottomNav } from "@/components/ui/BottomNav";
import { Button } from "@/components/ui/Button";
import { RaiseForm } from "./raise-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Raise a Cairn | Cairn",
  description: "Raise a new cairn on the trail",
};

export default async function RaisePage() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  const allowedToRaise = await canRaiseCairn(session.did);

  return (
    <div className="page">
      <NavBar showNav />

      <main className="page-content">
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-6)",
            paddingTop: "var(--space-4)",
            paddingBottom: "var(--space-12)",
          }}
        >
          <header style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
            <span className="meta">NEW WAYPOINT</span>
            <h1 style={{ fontSize: "var(--text-2xl)" }}>Raise a Cairn</h1>
          </header>

          {allowedToRaise ? (
            <RaiseForm handle={session.handle || session.did} />
          ) : (
            <section
              style={{
                padding: "var(--space-6)",
                background: "var(--color-bg-subtle)",
                border: "1px solid var(--color-bg-deep)",
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-4)",
              }}
            >
              <h2 style={{ fontSize: "var(--text-xl)" }}>
                Raising cairns is currently allowlisted
              </h2>
              <p style={{ margin: 0, color: "var(--color-text-muted)" }}>
                Signed in as{" "}
                <code
                  style={{
                    fontFamily: "var(--font-mono)",
                    fontSize: "var(--text-sm)",
                    color: "var(--color-text)",
                  }}
                >
                  @{session.handle || session.did}
                </code>
                . Raising new cairns is currently limited to invited keepers while
                Cairn settles in.
              </p>
              <p style={{ margin: 0, color: "var(--color-text-muted)" }}>
                Any ATProto account can already wander the Trail, visit cairns, leave
                tokens, and carry charms in their Journal.
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)" }}>
                <Link href="/">
                  <Button>Explore the Trail</Button>
                </Link>
                <Link href="/journal">
                  <Button variant="secondary">Open Journal</Button>
                </Link>
              </div>
            </section>
          )}
        </div>
      </main>

      <BottomNav />
    </div>
  );
}
