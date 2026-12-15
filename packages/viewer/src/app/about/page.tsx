import Link from "next/link";
import { NavBar } from "@/components/ui/NavBar";
import { Button } from "@/components/ui/Button";

const TOKEN_SYMBOLS = [
  { name: "Stone", glyph: "🪨", note: "A marker of arrival and presence" },
  { name: "Flower", glyph: "🌸", note: "Gratitude, remembrance, or beauty" },
  { name: "Candle", glyph: "🕯️", note: "A quiet light held in reflection" },
  { name: "Leaf", glyph: "🌿", note: "Renewal, seasons, and passing time" },
];

const cardStyle: React.CSSProperties = {
  padding: "var(--space-6)",
  background: "var(--color-bg-subtle)",
  border: "1px solid var(--color-bg-deep)",
  display: "flex",
  flexDirection: "column",
  gap: "var(--space-3)",
};

const mutedParagraphStyle: React.CSSProperties = {
  margin: 0,
  color: "var(--color-text-muted)",
};

export default function AboutPage() {
  return (
    <div className="page">
      <NavBar showNav />

      <main className="page-content">
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-6)",
            paddingTop: "var(--space-6)",
            paddingBottom: "var(--space-12)",
          }}
        >
          <header style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
            <span className="meta">ABOUT CAIRN</span>
            <h1>Waypoints for memory and meaning</h1>
            <p style={{ margin: 0, color: "var(--color-text-muted)" }}>
              Cairn is a quiet space for digital shrines, memorials, and landmarks on
              the decentralized ATProto network. Like stone stacks left along a mountain
              pass, each cairn marks a place worth pausing for.
            </p>
          </header>

          <section style={cardStyle}>
            <h2 style={{ fontSize: "var(--text-xl)" }}>The Trail</h2>
            <p style={mutedParagraphStyle}>
              Your Trail is an illustrated topographic landscape of the cairns you have
              raised, the ones you have visited, and public landmarks shared across the
              network. Pan across the terrain to wander, or share a map seed with a
              friend so you can walk the same contours together.
            </p>
          </section>

          <section style={cardStyle}>
            <h2 style={{ fontSize: "var(--text-xl)" }}>Raise a Cairn</h2>
            <p style={mutedParagraphStyle}>
              Raise a cairn for a person, a moment, a place, or a quiet intention. Give
              it imagery, a custom theme, tags, and moderation controls — and optionally
              print a QR code or write an NFC tag so physical places open directly to
              your digital shrine.
            </p>
          </section>

          <section style={cardStyle}>
            <h2 style={{ fontSize: "var(--text-xl)" }}>Visits &amp; Tokens</h2>
            <p style={mutedParagraphStyle}>
              Anyone with an ATProto account can sign in to mark a visit and leave a
              token. Depending on how a cairn is configured, visitors can choose a
              symbol and pair it with words, an image, or a link.
            </p>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(12rem, 1fr))",
                gap: "var(--space-3)",
                marginTop: "var(--space-2)",
              }}
            >
              {TOKEN_SYMBOLS.map((token) => (
                <div
                  key={token.name}
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "var(--space-3)",
                    padding: "var(--space-3)",
                    background: "var(--color-bg)",
                    border: "1px solid var(--color-bg-deep)",
                  }}
                >
                  <span style={{ fontSize: "var(--text-xl)", lineHeight: 1.2 }}>
                    {token.glyph}
                  </span>
                  <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
                    <span
                      style={{
                        fontFamily: "var(--font-mono)",
                        fontSize: "var(--text-sm)",
                        color: "var(--color-text)",
                      }}
                    >
                      {token.name}
                    </span>
                    <span
                      style={{
                        fontSize: "var(--text-xs)",
                        color: "var(--color-text-muted)",
                      }}
                    >
                      {token.note}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section style={cardStyle}>
            <h2 style={{ fontSize: "var(--text-xl)" }}>Charms</h2>
            <p style={mutedParagraphStyle}>
              A cairn can offer a charm — a blessing, relic, or keepsake granted when
              you visit or leave a token. You carry one charm at a time. Accepting a new
              charm archives your previous one in your Journal, and you can set down
              your current charm whenever you wish.
            </p>
          </section>

          <section style={cardStyle}>
            <h2 style={{ fontSize: "var(--text-xl)" }}>Owned by you on ATProto</h2>
            <p style={mutedParagraphStyle}>
              Cairn is built on the AT Protocol — the open network behind Bluesky. Every
              cairn, visit, token, display decision, and charm is stored directly in its
              author&apos;s personal data repository, using open lexicons under{" "}
              <code
                style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: "var(--text-sm)",
                  color: "var(--color-accent)",
                }}
              >
                garden.cairn.*
              </code>
              . Your data stays portable, verifiable, and yours — even if you change
              your handle.
            </p>
          </section>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)" }}>
            <Link href="/login">
              <Button>Sign in</Button>
            </Link>
            <Link href="/">
              <Button variant="secondary">Explore the Trail</Button>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
