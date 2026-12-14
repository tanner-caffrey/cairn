"use client";

import { useMemo, useState, useEffect, useRef } from "react";
import Link from "next/link";
import type { CairnMarker } from "@/lib/trail";
import { getStartingCenter } from "@/lib/trail";
import { useTerrainView } from "@/lib/terrain-client";
import styles from "./TrailMap.module.css";

// Fixed viewport dimensions
const VP_W = 640;
const VP_H = 640;

// Unicode glyphs for cairn markers
const MARKER_GLYPH: Record<string, string> = {
  mine: "◆",
  visited: "◇",
  discoverable: "✦",
};

function randomSeed() {
  return Math.random().toString(36).slice(2, 10);
}

interface TrailMapProps {
  markers: CairnMarker[];
  currentCharm?: { symbol: string; text: string } | null;
  seed: string;
  devMode?: boolean;
}

export function TrailMap({ markers, currentCharm, seed, devMode }: TrailMapProps) {
  const [playerPos, setPlayerPos] = useState<{ x: number; y: number } | null>(null);
  const [seedOverride, setSeedOverride] = useState<string | null>(null);

  const activeSeed = seedOverride ?? seed;

  // World-space center: average of user's cairns
  const center = useMemo(() => getStartingCenter(markers), [markers]);

  // Viewport top-left in world space
  const wx0 = center.x - VP_W / 2;
  const wy0 = center.y - VP_H / 2;

  // Terrain is generated in a Web Worker: world hydrology once per seed,
  // then a view (raster + contours + rivers + features) per viewport.
  const { view, pending } = useTerrainView(activeSeed, wx0, wy0, VP_W, VP_H);

  // Blit the grid-resolution RGBA raster onto the full-size canvas with
  // bilinear upscaling (hides the grid; keeps the hillshade soft).
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !view) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const small = document.createElement("canvas");
    small.width = view.cols;
    small.height = view.rows;
    const sctx = small.getContext("2d");
    if (!sctx) return;
    sctx.putImageData(new ImageData(view.rgba as Uint8ClampedArray<ArrayBuffer>, view.cols, view.rows), 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, VP_W, VP_H);
    ctx.drawImage(small, 0, 0, VP_W, VP_H);
  }, [view]);

  // Convert world coords → viewport pixel coords
  function worldToViewport(wx: number, wy: number) {
    return {
      x: wx - wx0,
      y: wy - wy0,
    };
  }

  // Player starts at center
  const player = playerPos ?? worldToViewport(center.x, center.y);

  return (
    <div className={styles.wrapper}>
      <div className={styles.mapContainer}>
        {/* Layer 1: Elevation fills × hillshade (raster) */}
        <canvas
          ref={canvasRef}
          className={styles.terrainCanvas}
          width={VP_W}
          height={VP_H}
          aria-hidden="true"
        />

        {/* Vector terrain layers */}
        {view && <svg
          className={styles.terrainSvg}
          viewBox={`0 0 ${VP_W} ${VP_H}`}
          aria-hidden="true"
        >

          {/* Layer 2: Rivers */}
          <g>
            {view.rivers.map((river, i) => (
              <path
                key={i}
                d={river.d}
                fill="none"
                stroke="#1F3D3A"
                strokeWidth={river.width}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
          </g>

          {/* Layer 4: Forest stipple */}
          <g>
            {view.forestDots.map((dot, i) => (
              <circle
                key={i}
                cx={dot.x}
                cy={dot.y}
                r={1.1}
                fill="var(--color-accent-secondary)"
                opacity={0.28}
              />
            ))}
          </g>

          {/* Layer 5: Organic trails */}
          <g>
            {view.trails.map((d, i) => (
              <path
                key={i}
                d={d}
                fill="none"
                stroke="var(--color-accent)"
                strokeWidth={1}
                strokeDasharray="4 4"
                strokeLinecap="round"
                opacity={0.45}
              />
            ))}
          </g>

          {/* Layer 6: Contour lines (uniform sepia, weight-only hierarchy) */}
          <g>
            {view.contours.map((contour) => (
              <path
                key={contour.level}
                d={contour.d}
                fill="none"
                stroke="#8A7560"
                strokeWidth={contour.isMajor ? 1.4 : 0.7}
                opacity={contour.isMajor ? 0.75 : 0.50}
                strokeLinecap="round"
              />
            ))}
          </g>
        </svg>}

        {/* Cairn markers */}
        {markers.map((marker) => {
          const vp = worldToViewport(marker.x, marker.y);
          // Only show markers within viewport
          if (vp.x < -24 || vp.x > VP_W + 24 || vp.y < -24 || vp.y > VP_H + 24) return null;
          return (
            <Link
              key={marker.uri}
              href={`/c/${marker.handle}/${marker.name}`}
              className={`${styles.marker} ${styles[marker.relation] ?? ""}`}
              style={{ left: vp.x, top: vp.y }}
              title={marker.title}
              onClick={() => setPlayerPos(vp)}
            >
              <span className={styles.markerGlyph} aria-hidden="true">
                {MARKER_GLYPH[marker.relation] ?? "✦"}
              </span>
              <span className={styles.markerLabel}>{marker.title}</span>
            </Link>
          );
        })}

        {/* Player position */}
        <div
          className={styles.player}
          style={{ left: player.x, top: player.y }}
          aria-label="Your position"
        />
      </div>

      {/* Charm HUD */}
      {currentCharm && (
        <div className={styles.charmHud}>
          <span>{currentCharm.symbol}</span>
          <span className={styles.charmText}>{currentCharm.text}</span>
        </div>
      )}

      {/* Dev: seed randomizer */}
      {devMode && (
        <div className={styles.devControls}>
          <span className={styles.devSeed}>{activeSeed}{pending ? " …" : ""}</span>
          <button
            className={styles.devButton}
            onClick={() => setSeedOverride(randomSeed())}
            type="button"
          >
            ⟳ randomize
          </button>

        </div>
      )}
    </div>
  );
}
