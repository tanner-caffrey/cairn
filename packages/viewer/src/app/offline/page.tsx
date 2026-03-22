import Link from "next/link";
import { NavBar } from "@/components/ui/NavBar";

export default function OfflinePage() {
  return (
    <div className="page">
      <NavBar />

      <main className="page-content">
        <section style={{ padding: "var(--space-4)", border: "1px solid var(--color-border)", borderRadius: "var(--radius)" }}>
          <h2 style={{ marginBottom: "var(--space-4)" }}>OFFLINE</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <p>You appear to be offline.</p>
            <p style={{ color: "var(--color-muted)" }}>
              Some cached cairns may still be viewable. Try visiting a cairn you&apos;ve
              recently viewed, or reconnect to continue.
            </p>
            <Link href="/" style={{ fontSize: "var(--font-size-sm)" }}>
              Return home
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
