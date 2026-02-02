import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionBar, Button, Card } from "@/components/srcl";
import { getSession } from "@/lib/session";

export default async function Home() {
  const session = await getSession();
  if (session) {
    redirect("/dashboard");
  }

  return (
    <div className="page">
      <ActionBar
        title="Cairn"
        right={
          <Link href="/login">
            <Button theme="SECONDARY">Sign in</Button>
          </Link>
        }
      />

      <main className="page-content">
        <div style={{ marginTop: "var(--space-16)" }}>
          <Card title="Welcome">
            <div className="stack">
              <p className="text-lg">
                Digital shrines for prayer, memory, offering, and witness.
              </p>
              <p className="text-muted">
                Cairn lets you create meaningful spaces on the decentralized web.
                Build shrines that others can visit, leave offerings, and
                receive blessings. Connect with the physical world and each other.
                Cairns can be for anything - meaningful, silly, or somewhere in between. 
                Note: Cairn is in active development and may change significantly. 
                Though we strive to allow compatibility of cairns over time, we cannot guarantee it.
              </p>
            </div>
          </Card>

          <div style={{ marginTop: "var(--space-8)" }}>
            <Card title="Cairn Templates">
              <div className="grid grid-2">
                <div className="stack" style={{ gap: "var(--space-2)" }}>
                  <span className="text-xl">🙏</span>
                  <strong>Prayer</strong>
                  <span className="text-muted text-xs">
                    A space for intentions and requests
                  </span>
                </div>
                <div className="stack" style={{ gap: "var(--space-2)" }}>
                  <span className="text-xl">🕯️</span>
                  <strong>Memorial</strong>
                  <span className="text-muted text-xs">
                    Honor those important to you
                  </span>
                </div>
                <div className="stack" style={{ gap: "var(--space-2)" }}>
                  <span className="text-xl">🌿</span>
                  <strong>Offering</strong>
                  <span className="text-muted text-xs">
                    Give thanks and gratitude
                  </span>
                </div>
                <div className="stack" style={{ gap: "var(--space-2)" }}>
                  <span className="text-xl">👁️</span>
                  <strong>Witness</strong>
                  <span className="text-muted text-xs">
                    Bear witness to cats (or anything else)
                  </span>
                </div>
              </div>
            </Card>
          </div>

          <div
            className="row"
            style={{ marginTop: "var(--space-8)", gap: "var(--space-4)" }}
          >
            <Link href="/login">
              <Button>Get started</Button>
            </Link>
            <Link href="/about">
              <Button theme="SECONDARY">Learn more</Button>
            </Link>
          </div>
        </div>
      </main>

      <footer
        className="text-center text-xs text-muted"
        style={{ padding: "var(--space-4)" }}
      >
        Built on ATProto
      </footer>
    </div>
  );
}
