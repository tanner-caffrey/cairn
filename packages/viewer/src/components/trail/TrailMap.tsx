"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import type { CairnMarker, TrailMarkerInput, TrailMarkerKind } from "@/lib/trail";
import {
  TRAIL_CANVAS_SIZE,
  getStartingCenter,
  randomWordSeed,
  uriToCoords,
} from "@/lib/trail";
import { useTerrainWorker, useTerrainWorkerView } from "@/lib/terrain-client";
import styles from "./TrailMap.module.css";

// Fixed logical viewport dimensions inside the 4000×4000 world
const VP_W = 640;
const VP_H = 640;
const MAX_CAM_X = TRAIL_CANVAS_SIZE - VP_W;
const MAX_CAM_Y = TRAIL_CANVAS_SIZE - VP_H;

const DRAG_THRESHOLD_PX = 5;
const DRAG_RENDER_THROTTLE_MS = 160;
const DRAG_RENDER_MIN_DELTA = 44;
const PAN_ANIMATION_MS = 280;
const KEYBOARD_PAN_STEP = 96;

const EDGE_INSET = 18;
const EDGE_MIN_SPACING = 22;
const MAX_EDGE_INDICATORS = 12;

const SEED_STORAGE_KEY = "cairn:trail-seed";
const SEED_CHANGE_EVENT = "cairn:seedchange";
const FALLBACK_SEED = "moss-hollow-ridge";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

// Unicode glyphs for cairn markers
const MARKER_GLYPH: Record<TrailMarkerKind, string> = {
  mine: "◆",
  visited: "◇",
  discoverable: "✦",
};

const KIND_PRIORITY: Record<TrailMarkerKind, number> = {
  mine: 0,
  visited: 1,
  discoverable: 2,
};

function clampCamX(x: number): number {
  return Math.max(0, Math.min(MAX_CAM_X, x));
}

function clampCamY(y: number): number {
  return Math.max(0, Math.min(MAX_CAM_Y, y));
}

function subscribeSeedOverride(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("popstate", onStoreChange);
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(SEED_CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("popstate", onStoreChange);
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(SEED_CHANGE_EVENT, onStoreChange);
  };
}

function getClientSeedOverride(): string | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const urlSeed = params.get("seed")?.trim();
  if (urlSeed) return urlSeed;
  try {
    const stored = window.localStorage.getItem(SEED_STORAGE_KEY)?.trim();
    if (stored) return stored;
  } catch {
    // Ignore storage access errors (private browsing, etc.)
  }
  return null;
}

function getServerSeedOverride(): string | null {
  return null;
}

interface NormalizedMarker {
  uri: string;
  title: string;
  href: string;
  kind: TrailMarkerKind;
  lastActivity?: string;
}

interface ResolvedMarker extends NormalizedMarker {
  x: number;
  y: number;
}

interface EdgeIndicator {
  uri: string;
  title: string;
  kind: TrailMarkerKind;
  x: number;
  y: number;
  angleDeg: number;
  worldX: number;
  worldY: number;
}

export interface TrailMapProps {
  /** Resolved cairns raised by the signed-in user */
  ownMarkers?: TrailMarkerInput[];
  /** Resolved cairns visited by the signed-in user */
  visitedMarkers?: TrailMarkerInput[];
  /** Public discoverable cairns across the network */
  discoverableMarkers?: TrailMarkerInput[];
  /** Legacy combined markers prop (supported for backward compatibility) */
  markers?: CairnMarker[];
  /** Currently carried charm, if any */
  currentCharm?: { symbol: string; text: string } | null;
  /** Default seed derived from the user's DID (e.g. didToWordSeed(session.did)) */
  defaultSeed?: string;
  /** Legacy alias for defaultSeed */
  seed?: string;
  /** @deprecated Seed bar is now visible for all users */
  devMode?: boolean;
}

export function TrailMap({
  ownMarkers,
  visitedMarkers,
  discoverableMarkers,
  markers,
  currentCharm,
  defaultSeed,
  seed,
}: TrailMapProps) {
  const homeSeed = (defaultSeed ?? seed ?? FALLBACK_SEED).trim() || FALLBACK_SEED;

  const seedOverride = useSyncExternalStore(
    subscribeSeedOverride,
    getClientSeedOverride,
    getServerSeedOverride,
  );
  const activeSeed = seedOverride ?? homeSeed;

  // Draft text in the seed input; null means "display activeSeed"
  const [draftSeed, setDraftSeed] = useState<string | null>(null);
  const seedInputValue = draftSeed ?? activeSeed;

  // Keep ?seed= URL param and localStorage aligned on mount / navigation
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlSeed = params.get("seed")?.trim();
    if (urlSeed) {
      try {
        if (urlSeed === homeSeed) {
          window.localStorage.removeItem(SEED_STORAGE_KEY);
        } else {
          window.localStorage.setItem(SEED_STORAGE_KEY, urlSeed);
        }
      } catch {
        // Ignore storage errors
      }
      return;
    }

    try {
      const stored = window.localStorage.getItem(SEED_STORAGE_KEY)?.trim();
      if (stored && stored !== homeSeed) {
        const url = new URL(window.location.href);
        url.searchParams.set("seed", stored);
        window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      }
    } catch {
      // Ignore storage errors
    }
  }, [homeSeed]);

  const applySeed = useCallback(
    (nextRaw: string) => {
      const next = nextRaw.trim();
      if (!next) return;
      const url = new URL(window.location.href);
      if (next === homeSeed) {
        url.searchParams.delete("seed");
        try {
          window.localStorage.removeItem(SEED_STORAGE_KEY);
        } catch {
          // Ignore storage errors
        }
      } else {
        url.searchParams.set("seed", next);
        try {
          window.localStorage.setItem(SEED_STORAGE_KEY, next);
        } catch {
          // Ignore storage errors
        }
      }
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      window.dispatchEvent(new Event(SEED_CHANGE_EVENT));
      setDraftSeed(null);
    },
    [homeSeed],
  );

  // Normalize & deduplicate incoming markers with priority mine > visited > discoverable
  const normalizedMarkers = useMemo<NormalizedMarker[]>(() => {
    const byUri = new Map<string, NormalizedMarker>();
    const insert = (item: NormalizedMarker) => {
      const existing = byUri.get(item.uri);
      if (
        !existing ||
        KIND_PRIORITY[item.kind] < KIND_PRIORITY[existing.kind]
      ) {
        byUri.set(item.uri, item);
      }
    };

    if (ownMarkers) {
      for (const m of ownMarkers) {
        insert({
          uri: m.uri,
          title: m.title,
          href: m.href,
          kind: "mine",
          lastActivity: m.lastActivity,
        });
      }
    }
    if (visitedMarkers) {
      for (const m of visitedMarkers) {
        insert({
          uri: m.uri,
          title: m.title,
          href: m.href,
          kind: "visited",
          lastActivity: m.lastActivity,
        });
      }
    }
    if (discoverableMarkers) {
      for (const m of discoverableMarkers) {
        insert({
          uri: m.uri,
          title: m.title,
          href: m.href,
          kind: "discoverable",
          lastActivity: m.lastActivity,
        });
      }
    }
    if (markers) {
      for (const m of markers) {
        insert({
          uri: m.uri,
          title: m.title,
          href: m.href ?? `/c/${m.handle}/${m.name}`,
          kind: m.relation,
          lastActivity: m.lastActivity,
        });
      }
    }

    return Array.from(byUri.values());
  }, [ownMarkers, visitedMarkers, discoverableMarkers, markers]);

  const markerUris = useMemo(
    () => normalizedMarkers.map((m) => m.uri),
    [normalizedMarkers],
  );

  // Shared Web Worker: resolves dry-land marker coordinates for activeSeed
  const terrain = useTerrainWorker(activeSeed, markerUris);
  const positionsReady =
    markerUris.length === 0 ||
    (!terrain.placing && terrain.positionsSeed === activeSeed);

  const resolvedMarkers = useMemo<ResolvedMarker[]>(
    () =>
      normalizedMarkers.map((m) => {
        const placed = terrain.positions[m.uri];
        const coords = placed ?? uriToCoords(m.uri, activeSeed);
        return { ...m, x: coords.x, y: coords.y };
      }),
    [normalizedMarkers, terrain.positions, activeSeed],
  );

  // Starting center & clamped home camera origin for the active seed
  const homeCenter = useMemo(
    () => getStartingCenter(resolvedMarkers),
    [resolvedMarkers],
  );
  const homeOrigin = useMemo(
    () => ({
      x: clampCamX(homeCenter.x - VP_W / 2),
      y: clampCamY(homeCenter.y - VP_H / 2),
    }),
    [homeCenter],
  );

  // Camera & requested view state, keyed by activeSeed so switching seeds recenters automatically
  const [panState, setPanState] = useState<{
    seed: string;
    camX: number;
    camY: number;
    reqX: number;
    reqY: number;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const activePan = panState && panState.seed === activeSeed ? panState : null;
  const camX = activePan ? activePan.camX : homeOrigin.x;
  const camY = activePan ? activePan.camY : homeOrigin.y;
  const reqX = activePan ? activePan.reqX : Math.round(homeOrigin.x);
  const reqY = activePan ? activePan.reqY : Math.round(homeOrigin.y);

  const isOffCenter =
    Math.hypot(camX - homeOrigin.x, camY - homeOrigin.y) > 16;

  // Request terrain view on the same worker once dry-land positions are resolved
  const { view, rendered, pending } = useTerrainWorkerView(
    terrain,
    activeSeed,
    reqX,
    reqY,
    VP_W,
    VP_H,
    positionsReady,
  );

  // Blit the grid-resolution RGBA raster onto the canvas synchronously with layout
  // so canvas pixels, SVG vectors, and CSS pan offset update in the same paint frame.
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useIsomorphicLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !view) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const small = document.createElement("canvas");
    small.width = view.cols;
    small.height = view.rows;
    const sctx = small.getContext("2d");
    if (!sctx) return;
    sctx.putImageData(
      new ImageData(
        view.rgba as Uint8ClampedArray<ArrayBuffer>,
        view.cols,
        view.rows,
      ),
      0,
      0,
    );
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, VP_W, VP_H);
    ctx.drawImage(small, 0, 0, VP_W, VP_H);
  }, [view]);

  // Refs for drag gesture, throttled worker refresh, and smooth programmatic pan animation
  const mapRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startCamX: number;
    startCamY: number;
    scale: number;
    dragging: boolean;
    lastReqTime: number;
    lastReqX: number;
    lastReqY: number;
    curCamX: number;
    curCamY: number;
  } | null>(null);
  const justDraggedRef = useRef(false);
  const animRafRef = useRef<number | null>(null);
  const throttleTimerRef = useRef<number | null>(null);

  const cancelAnimation = useCallback(() => {
    if (animRafRef.current !== null) {
      window.cancelAnimationFrame(animRafRef.current);
      animRafRef.current = null;
    }
  }, []);

  const clearThrottleTimer = useCallback(() => {
    if (throttleTimerRef.current !== null) {
      window.clearTimeout(throttleTimerRef.current);
      throttleTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelAnimation();
      clearThrottleTimer();
    };
  }, [cancelAnimation, clearThrottleTimer]);

  // Smoothly pan viewport so (worldX, worldY) sits at the center
  const panToOrigin = useCallback(
    (targetX: number, targetY: number) => {
      cancelAnimation();
      clearThrottleTimer();
      const clampedX = clampCamX(targetX);
      const clampedY = clampCamY(targetY);
      const targetReqX = Math.round(clampedX);
      const targetReqY = Math.round(clampedY);

      const startX = camX;
      const startY = camY;
      const dist = Math.hypot(clampedX - startX, clampedY - startY);

      // Immediately kick off worker render for the destination viewport
      if (dist < 2) {
        setPanState({
          seed: activeSeed,
          camX: clampedX,
          camY: clampedY,
          reqX: targetReqX,
          reqY: targetReqY,
        });
        return;
      }

      setPanState({
        seed: activeSeed,
        camX: startX,
        camY: startY,
        reqX: targetReqX,
        reqY: targetReqY,
      });

      const startTime = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - startTime) / PAN_ANIMATION_MS);
        const eased = 1 - Math.pow(1 - t, 3);
        const nextX = startX + (clampedX - startX) * eased;
        const nextY = startY + (clampedY - startY) * eased;

        setPanState({
          seed: activeSeed,
          camX: nextX,
          camY: nextY,
          reqX: targetReqX,
          reqY: targetReqY,
        });

        if (t < 1) {
          animRafRef.current = window.requestAnimationFrame(step);
        } else {
          animRafRef.current = null;
        }
      };

      animRafRef.current = window.requestAnimationFrame(step);
    },
    [activeSeed, camX, camY, cancelAnimation, clearThrottleTimer],
  );

  const panToWorld = useCallback(
    (worldX: number, worldY: number) => {
      panToOrigin(worldX - VP_W / 2, worldY - VP_H / 2);
    },
    [panToOrigin],
  );

  const handleRecenter = useCallback(() => {
    panToOrigin(homeOrigin.x, homeOrigin.y);
  }, [homeOrigin.x, homeOrigin.y, panToOrigin]);

  // Pointer & touch drag panning
  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("button")) return;

      const el = mapRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;

      cancelAnimation();
      clearThrottleTimer();

      dragRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startCamX: camX,
        startCamY: camY,
        scale: VP_W / rect.width,
        dragging: false,
        lastReqTime: performance.now(),
        lastReqX: reqX,
        lastReqY: reqY,
        curCamX: camX,
        curCamY: camY,
      };
    },
    [camX, camY, reqX, reqY, cancelAnimation, clearThrottleTimer],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;

      const dxClient = e.clientX - drag.startClientX;
      const dyClient = e.clientY - drag.startClientY;

      if (!drag.dragging) {
        if (Math.hypot(dxClient, dyClient) < DRAG_THRESHOLD_PX) return;
        drag.dragging = true;
        setIsDragging(true);
        try {
          mapRef.current?.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if capture is unsupported
        }
      }

      const nextCamX = clampCamX(drag.startCamX - dxClient * drag.scale);
      const nextCamY = clampCamY(drag.startCamY - dyClient * drag.scale);
      drag.curCamX = nextCamX;
      drag.curCamY = nextCamY;

      const now = performance.now();
      const movedFromReq = Math.hypot(
        nextCamX - drag.lastReqX,
        nextCamY - drag.lastReqY,
      );

      let nextReqX = drag.lastReqX;
      let nextReqY = drag.lastReqY;

      if (
        movedFromReq >= DRAG_RENDER_MIN_DELTA &&
        now - drag.lastReqTime >= DRAG_RENDER_THROTTLE_MS
      ) {
        nextReqX = Math.round(nextCamX);
        nextReqY = Math.round(nextCamY);
        drag.lastReqX = nextReqX;
        drag.lastReqY = nextReqY;
        drag.lastReqTime = now;
        clearThrottleTimer();
      } else if (
        movedFromReq >= DRAG_RENDER_MIN_DELTA &&
        throttleTimerRef.current === null
      ) {
        const remaining = Math.max(
          16,
          DRAG_RENDER_THROTTLE_MS - (now - drag.lastReqTime),
        );
        throttleTimerRef.current = window.setTimeout(() => {
          throttleTimerRef.current = null;
          const active = dragRef.current;
          if (!active || !active.dragging) return;
          const settledX = Math.round(active.curCamX);
          const settledY = Math.round(active.curCamY);
          active.lastReqX = settledX;
          active.lastReqY = settledY;
          active.lastReqTime = performance.now();
          setPanState({
            seed: activeSeed,
            camX: active.curCamX,
            camY: active.curCamY,
            reqX: settledX,
            reqY: settledY,
          });
        }, remaining);
      }

      setPanState({
        seed: activeSeed,
        camX: nextCamX,
        camY: nextCamY,
        reqX: nextReqX,
        reqY: nextReqY,
      });
    },
    [activeSeed, clearThrottleTimer],
  );

  const finishDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      dragRef.current = null;
      clearThrottleTimer();

      if (drag.dragging) {
        justDraggedRef.current = true;
        setIsDragging(false);
        try {
          if (mapRef.current?.hasPointerCapture(e.pointerId)) {
            mapRef.current.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore capture release errors
        }

        const settledX = Math.round(drag.curCamX);
        const settledY = Math.round(drag.curCamY);
        setPanState({
          seed: activeSeed,
          camX: drag.curCamX,
          camY: drag.curCamY,
          reqX: settledX,
          reqY: settledY,
        });
      }
    },
    [activeSeed, clearThrottleTimer],
  );

  const handleClickCapture = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (justDraggedRef.current) {
        justDraggedRef.current = false;
        e.preventDefault();
        e.stopPropagation();
      }
    },
    [],
  );

  const handleMapKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.target !== mapRef.current) return;
      let dx = 0;
      let dy = 0;
      if (e.key === "ArrowLeft") dx = -KEYBOARD_PAN_STEP;
      else if (e.key === "ArrowRight") dx = KEYBOARD_PAN_STEP;
      else if (e.key === "ArrowUp") dy = -KEYBOARD_PAN_STEP;
      else if (e.key === "ArrowDown") dy = KEYBOARD_PAN_STEP;
      else if (e.key === "Home" || e.key === "r" || e.key === "R") {
        e.preventDefault();
        handleRecenter();
        return;
      } else {
        return;
      }

      e.preventDefault();
      panToOrigin(camX + dx, camY + dy);
    },
    [camX, camY, handleRecenter, panToOrigin],
  );

  // Off-screen edge indicators pointing toward cairns outside the viewport
  const edgeIndicators = useMemo<EdgeIndicator[]>(() => {
    if (!positionsReady) return [];

    const cx = VP_W / 2;
    const cy = VP_H / 2;
    const halfW = cx - EDGE_INSET;
    const halfH = cy - EDGE_INSET;

    const candidates = resolvedMarkers
      .map((m) => {
        const vx = m.x - camX;
        const vy = m.y - camY;
        const isOffScreen =
          vx < 14 || vx > VP_W - 14 || vy < 14 || vy > VP_H - 14;
        if (!isOffScreen) return null;
        const dx = vx - cx;
        const dy = vy - cy;
        const dist = Math.hypot(dx, dy);
        return { marker: m, dx, dy, dist };
      })
      .filter((c): c is NonNullable<typeof c> => c !== null)
      .sort((a, b) => {
        const pDiff =
          KIND_PRIORITY[a.marker.kind] - KIND_PRIORITY[b.marker.kind];
        if (pDiff !== 0) return pDiff;
        return a.dist - b.dist;
      });

    const placed: EdgeIndicator[] = [];
    for (const item of candidates) {
      if (placed.length >= MAX_EDGE_INDICATORS) break;
      const { marker, dx, dy } = item;
      const tx = dx !== 0 ? halfW / Math.abs(dx) : Infinity;
      const ty = dy !== 0 ? halfH / Math.abs(dy) : Infinity;
      const t = Math.min(tx, ty);
      const ix = cx + dx * t;
      const iy = cy + dy * t;

      const overlaps = placed.some(
        (p) => Math.hypot(p.x - ix, p.y - iy) < EDGE_MIN_SPACING,
      );
      if (overlaps) continue;

      placed.push({
        uri: marker.uri,
        title: marker.title,
        kind: marker.kind,
        x: ix,
        y: iy,
        angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
        worldX: marker.x,
        worldY: marker.y,
      });
    }

    return placed;
  }, [positionsReady, resolvedMarkers, camX, camY]);

  // Smooth CSS translation delta between the currently rendered terrain tile and live camera
  const terrainMatchesSeed = rendered !== null && rendered.seed === activeSeed;
  const terrainOffsetX = terrainMatchesSeed ? rendered.wx0 - camX : 0;
  const terrainOffsetY = terrainMatchesSeed ? rendered.wy0 - camY : 0;

  // Home origin / trailhead marker in viewport space
  const homeVpX = homeCenter.x - camX;
  const homeVpY = homeCenter.y - camY;
  const showHomeDot =
    positionsReady &&
    homeVpX >= -16 &&
    homeVpX <= VP_W + 16 &&
    homeVpY >= -16 &&
    homeVpY <= VP_H + 16;

  const isSeedDirty =
    draftSeed !== null &&
    draftSeed.trim().length > 0 &&
    draftSeed.trim() !== activeSeed;
  const isHomeSeed = activeSeed === homeSeed;

  const handleSeedSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const candidate = seedInputValue.trim();
    if (!candidate) {
      setDraftSeed(null);
      return;
    }
    applySeed(candidate);
  };

  return (
    <div className={styles.wrapper}>
      <div
        ref={mapRef}
        className={`${styles.mapContainer}${isDragging ? ` ${styles.dragging}` : ""}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onClickCapture={handleClickCapture}
        onKeyDown={handleMapKeyDown}
        tabIndex={0}
        role="region"
        aria-label={`Trail map for seed ${activeSeed}. Drag or use arrow keys to pan.`}
      >
        {/* Pannable terrain layer (raster + vectors move together with zero lag) */}
        <div
          className={`${styles.terrainLayer}${!terrainMatchesSeed && pending ? ` ${styles.terrainDimmed}` : ""}`}
          style={{
            transform: `translate3d(${(terrainOffsetX / VP_W) * 100}%, ${(terrainOffsetY / VP_H) * 100}%, 0)`,
          }}
        >
          {/* Layer 1: Elevation fills × hillshade (raster) */}
          <canvas
            ref={canvasRef}
            className={styles.terrainCanvas}
            width={VP_W}
            height={VP_H}
            aria-hidden="true"
          />

          {/* Vector terrain layers */}
          {view && (
            <svg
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
                    opacity={contour.isMajor ? 0.75 : 0.5}
                    strokeLinecap="round"
                  />
                ))}
              </g>
            </svg>
          )}
        </div>

        {/* On-screen cairn markers */}
        {positionsReady &&
          resolvedMarkers.map((marker) => {
            const vx = marker.x - camX;
            const vy = marker.y - camY;
            if (vx < -24 || vx > VP_W + 24 || vy < -24 || vy > VP_H + 24) {
              return null;
            }
            return (
              <Link
                key={marker.uri}
                href={marker.href}
                draggable={false}
                className={`${styles.marker} ${styles[marker.kind] ?? ""}`}
                style={{
                  left: `${(vx / VP_W) * 100}%`,
                  top: `${(vy / VP_H) * 100}%`,
                }}
                title={marker.title}
              >
                <span className={styles.markerGlyph} aria-hidden="true">
                  {MARKER_GLYPH[marker.kind]}
                </span>
                <span className={styles.markerLabel}>{marker.title}</span>
              </Link>
            );
          })}

        {/* Trailhead / home position dot */}
        {showHomeDot && (
          <div
            className={styles.player}
            style={{
              left: `${(homeVpX / VP_W) * 100}%`,
              top: `${(homeVpY / VP_H) * 100}%`,
            }}
            aria-label="Your starting position"
          />
        )}

        {/* Clickable off-screen edge indicators */}
        {edgeIndicators.map((ind) => (
          <button
            key={ind.uri}
            type="button"
            className={`${styles.edgeIndicator} ${styles[`edge_${ind.kind}`] ?? ""}`}
            style={{
              left: `${(ind.x / VP_W) * 100}%`,
              top: `${(ind.y / VP_H) * 100}%`,
            }}
            onClick={() => panToWorld(ind.worldX, ind.worldY)}
            title={`Pan to ${ind.title}`}
            aria-label={`Pan to ${ind.title}`}
          >
            <svg
              className={styles.edgeArrow}
              style={{ transform: `rotate(${ind.angleDeg}deg)` }}
              width="12"
              height="12"
              viewBox="0 0 12 12"
              aria-hidden="true"
            >
              <path
                d="M3 2 L9 6 L3 10"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        ))}

        {/* Loading status pill while generating a new seed's world */}
        {(terrain.placing || (!terrainMatchesSeed && pending)) && (
          <div className={styles.statusPill} role="status" aria-live="polite">
            charting…
          </div>
        )}

        {/* Recenter button */}
        <button
          type="button"
          className={`${styles.recenterButton}${isOffCenter ? ` ${styles.recenterActive}` : ""}`}
          onClick={handleRecenter}
          aria-label="Recenter map"
          title="Recenter map"
        >
          <span aria-hidden="true">⌖</span>
          <span>Recenter</span>
        </button>
      </div>

      {/* Charm HUD */}
      {currentCharm && (
        <div className={styles.charmHud}>
          <span>{currentCharm.symbol}</span>
          <span className={styles.charmText}>{currentCharm.text}</span>
        </div>
      )}

      {/* User-facing seed bar */}
      <form className={styles.seedBar} onSubmit={handleSeedSubmit}>
        <label className={styles.seedLabel} htmlFor="trail-seed-input">
          Seed
        </label>
        <input
          id="trail-seed-input"
          className={styles.seedInput}
          type="text"
          value={seedInputValue}
          onChange={(e) => setDraftSeed(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setDraftSeed(null);
              e.currentTarget.blur();
            }
          }}
          placeholder="moss-hollow-ridge"
          spellCheck={false}
          autoComplete="off"
          aria-label="Map seed"
        />
        {isSeedDirty && (
          <button
            className={`${styles.seedButton} ${styles.seedApply}`}
            type="submit"
          >
            Apply
          </button>
        )}
        <button
          className={styles.seedButton}
          type="button"
          onClick={() => applySeed(randomWordSeed())}
          title="Explore a random map seed"
        >
          ⟳ Randomize
        </button>
        <button
          className={styles.seedButton}
          type="button"
          onClick={() => applySeed(homeSeed)}
          disabled={isHomeSeed}
          title={
            isHomeSeed
              ? "Viewing your personal map seed"
              : `Return to your map (${homeSeed})`
          }
        >
          My map
        </button>
      </form>
    </div>
  );
}
