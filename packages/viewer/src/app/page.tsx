import Link from "next/link";
import type { CairnRecord, VisitRecord } from "@cairn-garden/sdk";
import { getSession, getCairnAgent } from "@/lib/session";
import { resolveDidToHandle } from "@/lib/pds";
import { resolveCairnSummary, listDiscoverableCairns } from "@/lib/discovery";
import type { CairnSummary } from "@/lib/discovery";
import { NavBar } from "@/components/ui/NavBar";
import { BottomNav } from "@/components/ui/BottomNav";
import { Button } from "@/components/ui/Button";
import { TrailMap } from "@/components/trail/TrailMap";
import { LandingMap } from "@/components/trail/LandingMap";
import { didToWordSeed } from "@/lib/trail";
import type { TrailMarkerInput } from "@/lib/trail";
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

  const emptyCairns: { records: CairnRecord[] } = { records: [] };
  const emptyVisits: { records: VisitRecord[] } = { records: [] };
  const emptyDiscoverable: CairnSummary[] = [];

  const [userHandle, cairns, visits, charm, discoverable] = await Promise.all([
    isMock && "handle" in session
      ? Promise.resolve(session.handle)
      : resolveDidToHandle(session.did).catch(() => null),
    cairnAgent
      ? cairnAgent.listCairns(session.did, { limit: 50 }).catch(() => emptyCairns)
      : Promise.resolve(emptyCairns),
    cairnAgent
      ? cairnAgent.getVisits({ limit: 50 }).catch(() => emptyVisits)
      : Promise.resolve(emptyVisits),
    cairnAgent ? cairnAgent.getCharm().catch(() => null) : Promise.resolve(null),
    listDiscoverableCairns().catch(() => emptyDiscoverable),
  ] as const);

  // Build markers for user's own cairns
  const ownHandle = userHandle || session.did;
  const ownMarkers: TrailMarkerInput[] = cairns.records.map((r) => ({
    uri: r.uri,
    title: r.value.title,
    href: `/c/${ownHandle}/${r.value.name}`,
    kind: "mine",
    handle: ownHandle,
    name: r.value.name,
    lastActivity: r.value.createdAt,
  }));

  // Deduplicate visited cairns (excluding own cairns), keeping most recent visit date
  const ownUris = new Set(cairns.records.map((r) => r.uri));
  const visitedCairnUris = new Map<string, string>();
  for (const visit of visits.records) {
    if (!ownUris.has(visit.value.cairn)) {
      const existing = visitedCairnUris.get(visit.value.cairn);
      if (!existing || visit.value.createdAt > existing) {
        visitedCairnUris.set(visit.value.cairn, visit.value.createdAt);
      }
    }
  }

  // Resolve visited cairn summaries so markers link to /c/[handle]/[name] with real titles
  const resolvedVisits = await Promise.all(
    Array.from(visitedCairnUris.entries()).map(async ([cairnUri, lastVisit]) => {
      const summary = await resolveCairnSummary(cairnUri).catch(() => null);
      if (!summary) return null;
      return {
        uri: summary.uri,
        title: summary.title,
        href: `/c/${summary.handle}/${summary.name}`,
        kind: "visited" as const,
        handle: summary.handle,
        name: summary.name,
        lastActivity: lastVisit,
      };
    }),
  );

  const visitedMarkers: TrailMarkerInput[] = resolvedVisits.filter(
    (m): m is NonNullable<typeof m> => m !== null,
  );

  // Discoverable cairns across the network (excluding own and visited)
  const discoverableMarkers: TrailMarkerInput[] = discoverable
    .filter((c) => !ownUris.has(c.uri) && !visitedCairnUris.has(c.uri))
    .map((c) => ({
      uri: c.uri,
      title: c.title,
      href: `/c/${c.handle}/${c.name}`,
      kind: "discoverable",
      handle: c.handle,
      name: c.name,
      lastActivity: c.createdAt,
    }));

  const currentCharm = charm?.value.content
    ? {
        symbol: charm.value.content.symbol || "✦",
        text: charm.value.content.text || "A charm",
      }
    : null;

  const defaultSeed = didToWordSeed(session.did);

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
      <TrailMap
        ownMarkers={ownMarkers}
        visitedMarkers={visitedMarkers}
        discoverableMarkers={discoverableMarkers}
        currentCharm={currentCharm}
        defaultSeed={defaultSeed}
      />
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
                you&apos;ve been. A keepsake, a relic, a quiet mark of passage.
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
