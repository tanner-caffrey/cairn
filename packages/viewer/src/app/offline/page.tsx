import Link from "next/link";
import { ActionBar, Card } from "@/components/srcl";

export default function OfflinePage() {
  return (
    <div className="page">
      <ActionBar
        left={
          <Link href="/" style={{ textDecoration: "none" }}>
            Cairn
          </Link>
        }
      />

      <main className="page-content">
        <Card title="OFFLINE">
          <div className="stack" style={{ gap: "var(--space-4)" }}>
            <p>You appear to be offline.</p>
            <p className="text-muted">
              Some cached cairns may still be viewable. Try visiting a cairn you&apos;ve
              recently viewed, or reconnect to continue.
            </p>
            <Link href="/" className="text-sm">
              Return home
            </Link>
          </div>
        </Card>
      </main>
    </div>
  );
}
