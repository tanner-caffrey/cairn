import Link from "next/link";
import { getSession, getCairnAgent } from "@/lib/session";
import { resolveDidToHandle } from "@/lib/pds";
import { NavBar } from "@/components/ui/NavBar";
import { BottomNav } from "@/components/ui/BottomNav";
import { Button } from "@/components/ui/Button";
import { TrailMap } from "@/components/trail/TrailMap";
import { LandingMap } from "@/components/trail/LandingMap";
import { uriToCoords } from "@/lib/trail";
import type { CairnMarker } from "@/lib/trail";
import { isMockMode } from "@/lib/mock-data";
import styles from "./page.module.css";

export default async function Home() {
  const session = await getSession();

  if (session) {
    return <TrailPage />;
  }

  return <LandingPage />;
}

// ─── Logged-in: Trail ─────────────────────────────────────────────

async function TrailPage() {
  const session = (await getSession())!;
  const cairnAgent = await getCairnAgent();
  const isMock = "isMock" in session && session.isMock;

  let userHandle: string | null = null;
  if (isMock && "handle" in session) {
    userHandle = session.handle;
  } else {
    userHandle = await resolveDidToHandle(session.did);
  }

  // Fetch user's own cairns
  const cairns = await cairnAgent
    ?.listCairns(session.did, { limit: 50 })
    .catch(() => ({ records: [] })) ?? { records: [] };

  // Fetch visits
  const visits = await cairnAgent
    ?.getVisits({ limit: 50 })
    .catch(() => ({ records: [] })) ?? { records: [] };

  // Fetch current blessing
  const blessing = await cairnAgent
    ?.getBlessing()
    .catch(() => null) ?? null;

  // Build markers for own cairns
  const ownMarkers: CairnMarker[] = cairns.records.map((r) => ({
    uri: r.uri,
    name: r.value.name,
    title: r.value.title,
    type: "cairn",
    handle: userHandle || session.did,
    relation: "mine" as const,
    lastActivity: r.value.createdAt,
    ...uriToCoords(r.uri),
  }));

  // Build markers for visited cairns (that aren't our own)
  const ownUris = new Set(cairns.records.map((r) => r.uri));
  const visitedCairnUris = new Map<string, string>(); // cairn URI → most recent visit date
  for (const visit of visits.records) {
    if (!ownUris.has(visit.value.cairn)) {
      const existing = visitedCairnUris.get(visit.value.cairn);
      if (!existing || visit.value.createdAt > existing) {
        visitedCairnUris.set(visit.value.cairn, visit.value.createdAt);
      }
    }
  }

  const visitedMarkers: CairnMarker[] = Array.from(visitedCairnUris.entries()).map(
    ([cairnUri, lastVisit]) => {
      const did = cairnUri.split("/")[2] || "";
      const rkey = cairnUri.split("/").pop() || "";
      return {
        uri: cairnUri,
        name: rkey,
        title: rkey, // We don't have the full record — use rkey as fallback
        type: "cairn",
        handle: did,
        relation: "visited" as const,
        lastActivity: lastVisit,
        ...uriToCoords(cairnUri),
      };
    }
  );

  const markers = [...ownMarkers, ...visitedMarkers];

  const currentCharm = blessing?.value.content
    ? {
        symbol: blessing.value.content.symbol || "✦",
        text: blessing.value.content.text || "A charm",
      }
    : null;

  const seed = userHandle || session.did;

  return (
    <div className="page">
      <NavBar
        showNav
        right={
          <form action="/api/auth/logout" method="POST">
            <Button variant="ghost" type="submit">
              Sign out
            </Button>
          </form>
        }
      />
      <TrailMap markers={markers} currentCharm={currentCharm} seed={seed} devMode={isMockMode()} />
      <BottomNav />
    </div>
  );
}

// ─── Logged-out: Landing ──────────────────────────────────────────

function LandingPage() {
  return (
    <div className="page" style={{ position: "relative" }}>
      <LandingMap />

      <NavBar
        right={
          <Link href="/login">
            <Button variant="secondary">Sign in</Button>
          </Link>
        }
      />

      <main className="page-content" style={{ position: "relative", zIndex: 1 }}>
        {/* Hero */}
        <div className={styles.hero}>
          <h1 className={styles.title}>Cairn</h1>
          <p className={styles.definition}>
            <span className={styles.defWord}>cairn</span>{" "}
            <span className={styles.defPronunciation}>/kɛrn/</span>{" "}
            <span className={styles.defPartOfSpeech}>n.</span>{" "}
            a heap of stones set up as a memorial or landmark.
          </p>
          <p className={styles.description}>
            Explore trails. Discover cairns that others have raised.
            Leave a token from your journey. Carry a charm from where
            you&apos;ve been.
          </p>

          <div className={styles.actions}>
            <Link href="/login">
              <Button>Start walking</Button>
            </Link>
            <Link href="/about">
              <Button variant="secondary">Learn more</Button>
            </Link>
          </div>
        </div>

        {/* Trail narrative */}
        <div className={styles.trail}>
          <div className={styles.trailLine} aria-hidden="true" />

          <div className={styles.moment}>
            <div className={styles.momentDot} aria-hidden="true" />
            <div className={styles.momentContent}>
              <h3>Explore</h3>
              <p>
                Walk the trails. Your map is yours alone &mdash; shaped
                by a seed only you hold.
              </p>
            </div>
          </div>

          <div className={styles.moment}>
            <div className={styles.momentDot} aria-hidden="true" />
            <div className={styles.momentContent}>
              <h3>Discover</h3>
              <p>
                Come across cairns others have raised &mdash; or raise
                your own. A QR code on a bathroom stall, a link on a
                trailhead, a page someone built for someone they loved.
              </p>
            </div>
          </div>

          <div className={styles.moment}>
            <div className={styles.momentDot} aria-hidden="true" />
            <div className={styles.momentContent}>
              <h3>Leave a token</h3>
              <p>
                What you&apos;ve gathered along the way, you can leave
                behind. A stone, a note, an image. It lives in your
                record &mdash; nobody can erase it.
              </p>
            </div>
          </div>

          <div className={styles.moment}>
            <div className={styles.momentDot} aria-hidden="true" />
            <div className={styles.momentContent}>
              <h3>Carry a charm</h3>
              <p>
                One at a time, like something you picked up from a place
                you&apos;ve been. A blessing, a relic, a keepsake.
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className={styles.footer} style={{ position: "relative", zIndex: 1 }}>
        <Link href="/about">About</Link>
      </footer>
    </div>
  );
}
