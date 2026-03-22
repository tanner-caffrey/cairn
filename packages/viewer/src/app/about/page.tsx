import Link from "next/link";
import { NavBar } from "@/components/ui/NavBar";
import { Button } from "@/components/ui/Button";

const CAIRN_TYPES = [
  {
    name: "Prayer",
    symbol: "🙏",
    description: "A place for spiritual intentions and quiet reflection.",
  },
  {
    name: "Memorial",
    symbol: "🕯️",
    description: "A place to honor and remember those who have passed.",
  },
  {
    name: "Offering",
    symbol: "🌿",
    description: "A place to leave symbolic gifts and gratitude.",
  },
  {
    name: "Witness",
    symbol: "👁️",
    description: "A place to acknowledge truth and bear witness.",
  },
];

export default function AboutPage() {
  return (
    <div className="page">
      <NavBar />

      <main className="page-content">
        <div className="stack" style={{ gap: "var(--space-8)" }}>
          <section style={{ padding: "var(--space-4)", border: "1px solid var(--color-border)", borderRadius: "var(--radius)" }}>
            <h2 style={{ marginBottom: "var(--space-4)" }}>About</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <p>
                Cairn is a space for creating digital shrines on the decentralized
                ATProto network. Like the stone markers that guide travelers through
                wilderness, these digital cairns serve as waypoints for meaning,
                memory, and connection.
              </p>
            </div>
          </section>

          <section style={{ padding: "var(--space-4)", border: "1px solid var(--color-border)", borderRadius: "var(--radius)" }}>
            <h2 style={{ marginBottom: "var(--space-4)" }}>What is a cairn?</h2>
            <p style={{ color: "var(--color-muted)" }}>
              A cairn is a digital space you create where others can visit,
              interact, and receive blessings. Each cairn has a type that defines
              its purpose and the kinds of interactions it invites.
            </p>
          </section>

          <section style={{ padding: "var(--space-4)", border: "1px solid var(--color-border)", borderRadius: "var(--radius)" }}>
            <h2 style={{ marginBottom: "var(--space-4)" }}>Types of Cairns</h2>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "var(--space-4)",
              }}
            >
              {CAIRN_TYPES.map((type) => (
                <div
                  key={type.name}
                  className="row"
                  style={{
                    alignItems: "flex-start",
                    gap: "var(--space-3)",
                    padding: "var(--space-3)",
                    border: "1px solid var(--color-border)",
                  }}
                >
                  <span className="text-2xl">{type.symbol}</span>
                  <div>
                    <p style={{ margin: 0 }}>{type.name}</p>
                    <p className="text-xs text-muted" style={{ margin: 0 }}>
                      {type.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section style={{ padding: "var(--space-4)", border: "1px solid var(--color-border)", borderRadius: "var(--radius)" }}>
            <h2 style={{ marginBottom: "var(--space-4)" }}>Blessings</h2>
            <p style={{ color: "var(--color-muted)" }}>
              When you interact with a cairn, you may receive a blessing. You can
              carry one blessing at a time. When you receive a new blessing, your
              previous one is archived in your blessing history.
            </p>
          </section>

          <section style={{ padding: "var(--space-4)", border: "1px solid var(--color-border)", borderRadius: "var(--radius)" }}>
            <h2 style={{ marginBottom: "var(--space-4)" }}>Built on ATProto</h2>
            <p style={{ color: "var(--color-muted)" }}>
              Cairn is built on ATProto, the decentralized protocol behind
              Bluesky. Your cairns live in your personal data repository, and you
              own your data. Sign in with your Bluesky handle to get started.
            </p>
          </section>

          <div style={{ display: "flex", gap: "var(--space-4)" }}>
            <Link href="/login">
              <Button>Get started</Button>
            </Link>
            <Link href="/">
              <Button variant="secondary">Back home</Button>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
