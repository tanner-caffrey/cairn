import Link from "next/link";
import { NavBar } from "@/components/ui/NavBar";

export default function OfflinePage() {
  return (
    <div className="page">
      <NavBar />

      <main className="page-content">
        <div style={{ marginTop: "var(--space-8)" }}>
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
            <span className="meta">OFFLINE</span>
            <h2>You appear to be offline</h2>
            <p style={{ margin: 0, color: "var(--color-text-muted)" }}>
              Some cached cairns may still be viewable. Try opening a cairn you&apos;ve
              recently visited, or reconnect to continue.
            </p>
            <Link
              href="/"
              style={{
                fontFamily: "var(--font-mono)",
                fontSize: "var(--text-sm)",
              }}
            >
              Return to the Trail
            </Link>
          </section>
        </div>
      </main>
    </div>
  );
}
