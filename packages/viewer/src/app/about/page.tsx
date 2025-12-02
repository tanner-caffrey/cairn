import Link from "next/link";
import { ActionBar, Button, Card } from "@/components/srcl";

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
      <ActionBar
        left={
          <Link href="/" style={{ textDecoration: "none" }}>
            Cairn
          </Link>
        }
      />

      <main className="page-content">
        <div className="stack" style={{ gap: "var(--space-8)" }}>
          <Card title="About">
            <div className="stack">
              <p>
                Cairn is a space for creating digital shrines on the decentralized
                ATProto network. Like the stone markers that guide travelers through
                wilderness, these digital cairns serve as waypoints for meaning,
                memory, and connection.
              </p>
            </div>
          </Card>

          <Card title="What is a cairn?">
            <p className="text-muted">
              A cairn is a digital space you create where others can visit,
              interact, and receive blessings. Each cairn has a type that defines
              its purpose and the kinds of interactions it invites.
            </p>
          </Card>

          <Card title="Types of Cairns">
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
          </Card>

          <Card title="Blessings">
            <p className="text-muted">
              When you interact with a cairn, you may receive a blessing. You can
              carry one blessing at a time. When you receive a new blessing, your
              previous one is archived in your blessing history.
            </p>
          </Card>

          <Card title="Built on ATProto">
            <p className="text-muted">
              Cairn is built on ATProto, the decentralized protocol behind
              Bluesky. Your cairns live in your personal data repository, and you
              own your data. Sign in with your Bluesky handle to get started.
            </p>
          </Card>

          <div className="row" style={{ gap: "var(--space-4)" }}>
            <Link href="/login">
              <Button>Get started</Button>
            </Link>
            <Link href="/">
              <Button theme="SECONDARY">Back home</Button>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
