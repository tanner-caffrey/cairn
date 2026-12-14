"use client";

import styles from "./LandingMap.module.css";

/**
 * Static, blurred trail map shown behind the landing page.
 * Non-interactive — just atmosphere.
 */

// Fake cairn positions for the background decoration
const DEMO_MARKERS = [
  { x: 800, y: 600 },
  { x: 1200, y: 900 },
  { x: 1600, y: 700 },
  { x: 1000, y: 1400 },
  { x: 1800, y: 1200 },
  { x: 600, y: 1100 },
  { x: 2000, y: 500 },
  { x: 1400, y: 1600 },
  { x: 2200, y: 1000 },
  { x: 500, y: 1800 },
];

export function LandingMap() {
  return (
    <div className={styles.backdrop} aria-hidden="true">
      <div className={styles.canvas}>
        {/* Trail line connecting demo markers */}
        <svg className={styles.trailSvg} viewBox="0 0 3000 3000">
          <path
            d={`M ${DEMO_MARKERS.map((m) => `${m.x} ${m.y}`).join(" L ")}`}
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth="2"
            strokeDasharray="8 6"
            opacity="0.4"
          />
        </svg>

        {/* Dot markers */}
        {DEMO_MARKERS.map((m, i) => (
          <div
            key={i}
            className={styles.dot}
            style={{ left: m.x, top: m.y }}
          />
        ))}
      </div>
    </div>
  );
}
