/**
 * Terrain generation for the Cairn trail map.
 *
 * Two stages, both pure (no DOM) so they can run in a Web Worker:
 *
 *   generateWorld(seed)  — once per seed. Domain-warped fBm + ridged noise
 *     over the whole world at coarse resolution, then priority-flood
 *     depression filling and iterated stream-power erosion. Yields the
 *     eroded surface, lakes, and a river network that is a pure function
 *     of (seed, world coords): the same river exists no matter where you look.
 *
 *   generateView(world, wx0, wy0, w, h) — per viewport. Bicubic sample of
 *     the world surface plus fine detail noise → hillshaded hypsometric
 *     raster, marching-squares contours, clipped rivers, forest, trails.
 */

import { createNoise2D } from "simplex-noise";
import type { NoiseFunction2D } from "simplex-noise";

// ─── Constants ─────────────────────────────────────────────────────

/** World extent (matches trail.ts CANVAS_SIZE) plus a margin so views near
 *  the edge still have terrain. */
export const WORLD_SIZE = 4000;
const WORLD_MARGIN = 400;
/** World hydrology cell size in world px. */
const WORLD_CELL = 10;

/** View grid resolution across the viewport width. */
const VIEW_RES = 180;

/** Noise shaping */
const FBM_SCALE = 0.0025;
const FBM_OCTAVES = 5;
const FBM_LACUNARITY = 2.0;
const FBM_GAIN = 0.5;
const WARP_OCTAVES = 2;
const WARP_STRENGTH = 140;
const RIDGE_OCTAVES = 3;
const RIDGE_MIX = 0.35;
const STRETCH_LO = 0.24;
const STRETCH_HI = 0.74;
/** Fine detail added at view time (±amplitude). */
const DETAIL_SCALE = 0.02;
const DETAIL_AMP = 0.010;

/** Contour elevation thresholds. */
const CONTOUR_LEVELS = [
  0.05, 0.10, 0.15, 0.20, 0.25, 0.30, 0.35, 0.40, 0.45,
  0.50, 0.55, 0.60, 0.65, 0.70, 0.75, 0.80, 0.85, 0.90, 0.95,
];
const MAJOR_LEVELS = new Set([0.25, 0.50, 0.75]);

/** Elevation zones */
const WATER_DEEP    = 0.18;
const WATER_SHALLOW = 0.26;   // sea level
const FOREST_MIN    = 0.33;
const FOREST_MAX    = 0.58;
const TRAIL_MIN     = 0.30;
const TRAIL_MAX     = 0.65;

/** Hydrology (flow units are world cells; RIVER_FLOW_MIN scaled from the
 *  old 3.6px-cell tuning of 600 → ×(3.6/10)² ≈ 80) */
const FLOOD_EPS       = 1e-5;
const EROSION_ITERS   = 5;
const EROSION_K       = 0.08; // tuned for 10px cells (√A smaller than at view res)
const EROSION_MAX     = 0.012;
const LAKE_MIN_DEPTH  = 0.012;
const CHANNEL_DEPTH   = 0.007;  // river incision per ln(flow/min + 1)
const RIVER_FLOW_MIN  = 80;

// ─── Seed → noise ─────────────────────────────────────────────────

function seedToRng(seed: string): () => number {
  let h = 5381;
  for (let i = 0; i < seed.length; i++) {
    h = ((h << 5) + h + seed.charCodeAt(i)) | 0;
  }
  let s = Math.abs(h) >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic 0–1 hash of an integer pair (for per-cell decoration). */
function hash2(x: number, y: number, salt: number): number {
  let h = (x * 374761393 + y * 668265263 + salt * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function createTerrainNoise(seed: string): NoiseFunction2D {
  return createNoise2D(seedToRng(seed));
}

// ─── Heightmap ────────────────────────────────────────────────────

function fBm(noise: NoiseFunction2D, wx: number, wy: number, octaves: number, scale = FBM_SCALE): number {
  let value = 0, amplitude = 0.5, frequency = 1, maxAmp = 0;
  for (let i = 0; i < octaves; i++) {
    value += noise(wx * frequency * scale, wy * frequency * scale) * amplitude;
    maxAmp += amplitude;
    amplitude *= FBM_GAIN;
    frequency *= FBM_LACUNARITY;
  }
  return (value / maxAmp + 1) / 2;
}

function ridged(noise: NoiseFunction2D, wx: number, wy: number, octaves: number): number {
  let value = 0, amplitude = 0.5, frequency = 1, maxAmp = 0, weight = 1;
  for (let i = 0; i < octaves; i++) {
    let s = 1 - Math.abs(noise(wx * frequency * FBM_SCALE, wy * frequency * FBM_SCALE));
    s = s * s * weight;
    weight = Math.min(1, Math.max(0, s * 2));
    value += s * amplitude;
    maxAmp += amplitude;
    amplitude *= FBM_GAIN;
    frequency *= FBM_LACUNARITY;
  }
  return value / maxAmp;
}

/** Domain-warped, ridge-blended, stretched base elevation in [0, 1]. */
export function heightAt(noise: NoiseFunction2D, wx: number, wy: number): number {
  const qx = fBm(noise, wx + 3100, wy + 1700, WARP_OCTAVES) - 0.5;
  const qy = fBm(noise, wx - 2300, wy + 4100, WARP_OCTAVES) - 0.5;
  const px = wx + qx * 2 * WARP_STRENGTH;
  const py = wy + qy * 2 * WARP_STRENGTH;
  const base = fBm(noise, px, py, FBM_OCTAVES);
  const ridge = ridged(noise, px + 800, py - 600, RIDGE_OCTAVES);
  const h = base * (1 - RIDGE_MIX) + ridge * RIDGE_MIX;
  const t = (h - STRETCH_LO) / (STRETCH_HI - STRETCH_LO);
  return Math.min(0.995, Math.max(0.005, t));
}

// ─── Priority-flood depression filling ────────────────────────────

/** Binary min-heap over cell indices keyed by elevation (typed arrays, no allocs). */
class MinHeap {
  private keys: Float64Array;
  private vals: Int32Array;
  size = 0;
  constructor(capacity: number) {
    this.keys = new Float64Array(capacity);
    this.vals = new Int32Array(capacity);
  }
  push(key: number, val: number) {
    const k = this.keys, v = this.vals;
    let i = this.size++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p]; v[i] = v[p];
      i = p;
    }
    k[i] = key; v[i] = val;
  }
  pop(): number {
    const k = this.keys, v = this.vals;
    const top = v[0];
    const n = --this.size;
    if (n > 0) {
      const key = k[n], val = v[n];
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && k[c + 1] < k[c]) c++;
        if (k[c] >= key) break;
        k[i] = k[c]; v[i] = v[c];
        i = c;
      }
      k[i] = key; v[i] = val;
    }
    return top;
  }
}

const D8X = [-1, 0, 1, -1, 1, -1, 0, 1];
const D8Y = [-1, -1, -1, 0, 0, 1, 1, 1];
const D8DIST = [1.414, 1, 1.414, 1, 1, 1.414, 1, 1.414];

/**
 * Barnes et al. priority-flood: raise every pit until it drains.
 * Outlets are the grid border and any cell at/below sea level.
 * Returns a new grid where every land cell has a strictly lower neighbor.
 */
function priorityFlood(
  grid: Float32Array, cols: number, rows: number,
): { filled: Float32Array; order: Uint32Array } {
  const n = cols * rows;
  const filled = new Float32Array(grid);
  const visited = new Uint8Array(n);
  const order = new Uint32Array(n); // cells in ascending filled-elevation order
  let k = 0;
  const heap = new MinHeap(n);

  for (let i = 0; i < n; i++) {
    const x = i % cols, y = (i / cols) | 0;
    const border = x === 0 || y === 0 || x === cols - 1 || y === rows - 1;
    if (border || grid[i] <= WATER_SHALLOW) {
      visited[i] = 1;
      heap.push(filled[i], i);
    }
  }

  while (heap.size > 0) {
    const c = heap.pop();
    order[k++] = c;
    const cx = c % cols, cy = (c / cols) | 0;
    for (let d = 0; d < 8; d++) {
      const nx = cx + D8X[d], ny = cy + D8Y[d];
      if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
      const ni = ny * cols + nx;
      if (visited[ni]) continue;
      visited[ni] = 1;
      if (filled[ni] <= filled[c]) filled[ni] = filled[c] + FLOOD_EPS;
      heap.push(filled[ni], ni);
    }
  }
  return { filled, order };
}

// ─── D8 flow accumulation ─────────────────────────────────────────

interface FlowResult {
  flow: Float32Array;   // accumulated upstream cells (incl. self)
  down: Int32Array;     // downstream neighbor index, or -1 at outlets
}

/**
 * D8 steepest-descent flow routing on a depression-free grid.
 * `order` is the ascending-elevation cell order from priorityFlood.
 */
function computeFlow(
  grid: Float32Array, cols: number, rows: number, order: Uint32Array,
): FlowResult {
  const n = cols * rows;
  const flow = new Float32Array(n).fill(1);
  const down = new Int32Array(n).fill(-1);
  const D8OFF = D8Y.map((dy, k) => dy * cols + D8X[k]);

  // Interior cells: no bounds checks. Border cells are outlets (down = -1).
  for (let cy = 1; cy < rows - 1; cy++) {
    for (let cx = 1; cx < cols - 1; cx++) {
      const i = cy * cols + cx;
      const e = grid[i];
      let best = 0, bestIdx = -1;
      for (let d = 0; d < 8; d++) {
        const ni = i + D8OFF[d];
        const slope = (e - grid[ni]) / D8DIST[d];
        if (slope > best) { best = slope; bestIdx = ni; }
      }
      down[i] = bestIdx;
    }
  }

  for (let k = n - 1; k >= 0; k--) {
    const i = order[k];
    const d = down[i];
    if (d >= 0) flow[d] += flow[i];
  }
  return { flow, down };
}

// ─── Stream-power erosion ─────────────────────────────────────────

/**
 * Iterated stream-power erosion: Δh = −K · √A · slope, with flow
 * recomputed every pass so tributaries deepen the valleys they feed.
 * Sea cells are never eroded. Returns the eroded (unfilled) grid.
 */
function erode(grid: Float32Array, cols: number, rows: number): Float32Array {
  const n = cols * rows;
  let h = new Float32Array(grid);
  const scratch = new Float32Array(n);

  for (let iter = 0; iter < EROSION_ITERS; iter++) {
    const { filled, order } = priorityFlood(h, cols, rows);
    const { flow, down } = computeFlow(filled, cols, rows, order);

    for (let i = 0; i < n; i++) {
      const d = down[i];
      if (d < 0 || h[i] <= WATER_SHALLOW) { scratch[i] = h[i]; continue; }
      const cx = i % cols, cy = (i / cols) | 0;
      const dx = Math.abs(cx - d % cols), dy = Math.abs(cy - ((d / cols) | 0));
      const dist = dx && dy ? 1.414 : 1;
      const slope = Math.max(0, (filled[i] - filled[d]) / dist);
      const carve = Math.min(EROSION_MAX, EROSION_K * Math.sqrt(flow[i]) * slope);
      // Never cut below the downstream cell (keeps drainage monotone)
      scratch[i] = Math.max(h[d] + FLOOD_EPS, h[i] - carve, WATER_SHALLOW + 0.001);
    }

    // Light smoothing to keep valley walls from going jagged
    const next = new Float32Array(scratch);
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        const i = y * cols + x;
        let s = scratch[i] * 4;
        s += scratch[i - 1] + scratch[i + 1] + scratch[i - cols] + scratch[i + cols];
        next[i] = s / 8;
      }
    }
    h = next;
  }
  return h;
}


// ─── Rivers (world space) ─────────────────────────────────────────

export interface RiverSegment {
  /** Polyline points in world px, Chaikin-smoothed. */
  pts: Float32Array; // [x0,y0,x1,y1,...]
  width: number;
  /** Bounding box in world px for cheap view clipping. */
  minX: number; minY: number; maxX: number; maxY: number;
}

function riverWidth(f: number): number {
  return Math.min(4.5, 0.6 + Math.log(f / RIVER_FLOW_MIN + 1) * 1.0);
}

/**
 * Trace rivers downstream from every source cell along D8 pointers,
 * stopping at a confluence, the sea, or the edge. Each river is emitted
 * as short segments whose width follows local flow.
 */
function extractRivers(
  flow: Float32Array, down: Int32Array, surface: Float32Array, lakes: Uint8Array,
  cols: number, rows: number, cell: number, ox: number, oy: number,
): RiverSegment[] {
  const n = cols * rows;
  const isRiver = (i: number) => flow[i] >= RIVER_FLOW_MIN;
  const hasUpstream = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (isRiver(i) && down[i] >= 0 && isRiver(down[i])) hasUpstream[down[i]] = 1;
  }
  const sources: number[] = [];
  for (let i = 0; i < n; i++) if (isRiver(i) && !hasUpstream[i]) sources.push(i);

  const drawn = new Uint8Array(n);
  const rivers: RiverSegment[] = [];
  const SEG = 10;

  for (const src of sources) {
    const cells: number[] = [];
    let i = src;
    while (i >= 0 && isRiver(i)) {
      cells.push(i);
      if (drawn[i]) break;
      drawn[i] = 1;
      // Stop one cell into the sea / a lake so the mouth meets the water.
      if (surface[i] <= WATER_SHALLOW || lakes[i]) break;
      i = down[i];
    }
    if (cells.length < 3) continue;

    const raw: [number, number][] = cells.map((c) => [
      ox + (c % cols) * cell, oy + ((c / cols) | 0) * cell,
    ]);
    // D8 paths are 8-direction stair-steps: relax them (Laplacian, ends
    // pinned) to break up the 45°/90° runs, then Chaikin for curvature.
    const smooth = chaikin(relax(raw, 4), 2);
    const flowAt = (k: number) =>
      flow[cells[Math.min(cells.length - 1, Math.floor((k / smooth.length) * cells.length))]];

    for (let k = 0; k < smooth.length - 1; k += SEG) {
      const end = Math.min(smooth.length - 1, k + SEG);
      const slice = smooth.slice(k, end + 1);
      if (slice.length < 2) continue;
      const pts = new Float32Array(slice.length * 2);
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      slice.forEach(([x, y], j) => {
        pts[j * 2] = x; pts[j * 2 + 1] = y;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      });
      rivers.push({ pts, width: riverWidth(flowAt((k + end) / 2)), minX, minY, maxX, maxY });
    }
  }
  return rivers;
}

// ─── World ────────────────────────────────────────────────────────

export interface World {
  seed: string;
  cols: number;
  rows: number;
  cell: number;
  /** World px of grid cell (0,0). */
  ox: number;
  oy: number;
  /** Eroded surface with lakes flattened at their fill level. */
  surface: Float32Array;
  flow: Float32Array;
  lakes: Uint8Array;
  rivers: RiverSegment[];
}

export function generateWorld(seed: string): World {
  const noise = createTerrainNoise(seed);
  const ox = -WORLD_MARGIN, oy = -WORLD_MARGIN;
  const extent = WORLD_SIZE + WORLD_MARGIN * 2;
  const cols = Math.ceil(extent / WORLD_CELL) + 1;
  const rows = cols;
  const n = cols * rows;

  const base = new Float32Array(n);
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      base[gy * cols + gx] = heightAt(noise, ox + gx * WORLD_CELL, oy + gy * WORLD_CELL);
    }
  }

  const eroded = erode(base, cols, rows);
  const { filled, order } = priorityFlood(eroded, cols, rows);
  const { flow, down } = computeFlow(filled, cols, rows, order);

  // Display surface: the *filled* grid, so every shallow pit the router
  // crossed is a flat (not a phantom lip the river appears to climb).
  // Deep basins are lakes. River cells are then incised into a channel
  // whose depth grows with flow, walked downstream-first so the channel
  // bed stays monotonic.
  const lakes = new Uint8Array(n);
  const surface = new Float32Array(filled);
  for (let i = 0; i < n; i++) {
    if (eroded[i] > WATER_SHALLOW && filled[i] - eroded[i] > LAKE_MIN_DEPTH) lakes[i] = 1;
  }
  for (let k = 0; k < n; k++) {
    const i = order[k];
    if (flow[i] < RIVER_FLOW_MIN || lakes[i] || surface[i] <= WATER_SHALLOW) continue;
    const d = down[i];
    if (d < 0) continue;
    const depth = CHANNEL_DEPTH * Math.log(flow[i] / RIVER_FLOW_MIN + 1);
    surface[i] = Math.max(surface[d] + FLOOD_EPS, WATER_SHALLOW + 0.001, filled[i] - depth);
  }

  const rivers = extractRivers(flow, down, surface, lakes, cols, rows, WORLD_CELL, ox, oy);
  return { seed, cols, rows, cell: WORLD_CELL, ox, oy, surface, flow, lakes, rivers };
}

// ─── Sampling ─────────────────────────────────────────────────────

/** Catmull-Rom bicubic sample of a world grid at world px (wx, wy). */
function sampleBicubic(grid: Float32Array, cols: number, rows: number, fx: number, fy: number): number {
  const x = Math.min(cols - 1.001, Math.max(0, fx));
  const y = Math.min(rows - 1.001, Math.max(0, fy));
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const tx = x - x0, ty = y - y0;
  const at = (gx: number, gy: number) =>
    grid[Math.min(rows - 1, Math.max(0, gy)) * cols + Math.min(cols - 1, Math.max(0, gx))];
  const cr = (p0: number, p1: number, p2: number, p3: number, t: number) =>
    0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  const r = [-1, 0, 1, 2].map((dy) =>
    cr(at(x0 - 1, y0 + dy), at(x0, y0 + dy), at(x0 + 1, y0 + dy), at(x0 + 2, y0 + dy), tx),
  );
  return cr(r[0], r[1], r[2], r[3], ty);
}

function sampleNearest(grid: Uint8Array | Float32Array, cols: number, rows: number, fx: number, fy: number): number {
  const gx = Math.min(cols - 1, Math.max(0, Math.round(fx)));
  const gy = Math.min(rows - 1, Math.max(0, Math.round(fy)));
  return grid[gy * cols + gx];
}

// ─── Marching squares ─────────────────────────────────────────────

function lerp(t: number, a: number, b: number, pa: number, pb: number): number {
  if (Math.abs(b - a) < 1e-10) return pa;
  return pa + ((t - a) / (b - a)) * (pb - pa);
}

export interface ContourPath {
  d: string;
  isMajor: boolean;
  level: number;
}

function contoursFromGrid(
  grid: Float32Array, cols: number, rows: number, cellW: number, cellH: number,
): ContourPath[] {
  const results: ContourPath[] = [];
  // Edge index: 0=T 1=R 2=B 3=L. Each case lists pairs of edges to connect.
  const CASES: number[][] = [
    [], [3, 2], [2, 1], [3, 1], [0, 1], [0, 3, 2, 1], [0, 2], [0, 3],
    [0, 3], [0, 2], [3, 2, 0, 1], [0, 1], [3, 1], [2, 1], [3, 2], [],
  ];
  // Stable integer key for a crossing point on a grid edge, so segments
  // that share an endpoint can be joined exactly (no float comparisons).
  // Horizontal edge (T/B) at row r, col c → key 2*(r*cols+c); vertical → +1.
  const edgeKey = (cx: number, cy: number, edge: number) => {
    switch (edge) {
      case 0: return 2 * (cy * cols + cx);
      case 2: return 2 * ((cy + 1) * cols + cx);
      case 1: return 2 * (cy * cols + cx + 1) + 1;
      default: return 2 * (cy * cols + cx) + 1;
    }
  };

  for (const level of CONTOUR_LEVELS) {
    // Segments as [keyA, keyB] with point coords stored per key
    const px = new Map<number, number>();
    const py = new Map<number, number>();
    const segA: number[] = [], segB: number[] = [];

    for (let cy = 0; cy < rows - 1; cy++) {
      const r0 = cy * cols, r1 = r0 + cols;
      const pyT = cy * cellH, pyB = pyT + cellH;
      for (let cx = 0; cx < cols - 1; cx++) {
        const vTL = grid[r0 + cx], vTR = grid[r0 + cx + 1];
        const vBL = grid[r1 + cx], vBR = grid[r1 + cx + 1];
        const c =
          (vTL >= level ? 8 : 0) | (vTR >= level ? 4 : 0) |
          (vBR >= level ? 2 : 0) | (vBL >= level ? 1 : 0);
        if (c === 0 || c === 15) continue;

        const pxL = cx * cellW, pxR = pxL + cellW;
        const edges = CASES[c];
        for (let e = 0; e < edges.length; e++) {
          const edge = edges[e];
          const key = edgeKey(cx, cy, edge);
          if (!px.has(key)) {
            let x: number, y: number;
            switch (edge) {
              case 0: x = lerp(level, vTL, vTR, pxL, pxR); y = pyT; break;
              case 1: x = pxR; y = lerp(level, vTR, vBR, pyT, pyB); break;
              case 2: x = lerp(level, vBL, vBR, pxL, pxR); y = pyB; break;
              default: x = pxL; y = lerp(level, vTL, vBL, pyT, pyB); break;
            }
            px.set(key, x); py.set(key, y);
          }
          if (e % 2 === 0) segA.push(key); else segB.push(key);
        }
      }
    }
    if (segA.length === 0) continue;

    // Build adjacency: each key → up to 2 segment indices
    const adj = new Map<number, number[]>();
    for (let i = 0; i < segA.length; i++) {
      (adj.get(segA[i]) ?? adj.set(segA[i], []).get(segA[i])!).push(i);
      (adj.get(segB[i]) ?? adj.set(segB[i], []).get(segB[i])!).push(i);
    }

    // Walk chains. Start from endpoints (degree 1) first so open lines
    // are traced end-to-end; remaining segments form closed loops.
    const used = new Uint8Array(segA.length);
    const parts: string[] = [];
    const walk = (startSeg: number, startKey: number) => {
      const keys: number[] = [startKey];
      let seg = startSeg, key = startKey;
      while (seg >= 0 && !used[seg]) {
        used[seg] = 1;
        key = segA[seg] === key ? segB[seg] : segA[seg];
        keys.push(key);
        const next = adj.get(key)!;
        seg = next[0] === seg ? (next[1] ?? -1) : next[0];
      }
      const pts = keys.map((k) => [px.get(k)!, py.get(k)!] as [number, number]);
      const closed = keys[0] === keys[keys.length - 1];
      const smooth = chaikin(pts, 1, closed);
      parts.push(ptsToPath(smooth) + (closed ? " Z" : ""));
    };
    for (const [key, segs] of adj) {
      if (segs.length === 1 && !used[segs[0]]) walk(segs[0], key);
    }
    for (let i = 0; i < segA.length; i++) {
      if (!used[i]) walk(i, segA[i]);
    }

    results.push({ d: parts.join(" "), isMajor: MAJOR_LEVELS.has(level), level });
  }
  return results;
}


// ─── Hillshade ────────────────────────────────────────────────────

/** NW light (azimuth 315°, altitude 45°). Brightness 0–1 per cell. */
function computeHillshade(grid: Float32Array, cols: number, rows: number): Float32Array {
  const shade = new Float32Array(cols * rows).fill(0.5);
  const az = (315 * Math.PI) / 180, alt = (45 * Math.PI) / 180;
  const lx = Math.cos(alt) * Math.sin(az), ly = Math.cos(alt) * Math.cos(az), lz = Math.sin(alt);
  const zFactor = 14;
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      const i = y * cols + x;
      const dzdx = ((grid[i + 1] - grid[i - 1]) / 2) * zFactor;
      const dzdy = ((grid[i + cols] - grid[i - cols]) / 2) * zFactor;
      const nx = -dzdx, ny = -dzdy, nz = 1;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      shade[i] = Math.max(0, Math.min(1, (nx * lx + ny * ly + nz * lz) / len));
    }
  }
  return shade;
}

// ─── Colors ───────────────────────────────────────────────────────

/** Hypsometric ramp as [r,g,b]. Dark to match Moss & Stone. */
function elevationRGB(e: number): [number, number, number] {
  if (e < WATER_DEEP)    return [0x15, 0x28, 0x28];
  if (e < WATER_SHALLOW) return [0x1A, 0x2E, 0x2C];
  if (e < 0.34)          return [0x1A, 0x28, 0x19];
  if (e < 0.44)          return [0x1C, 0x2C, 0x1A];
  if (e < 0.54)          return [0x1E, 0x30, 0x1C];
  if (e < 0.64)          return [0x22, 0x32, 0x1E];
  if (e < 0.74)          return [0x28, 0x2E, 0x20];
  if (e < 0.84)          return [0x30, 0x2C, 0x22];
  return [0x3A, 0x32, 0x24];
}
const LAKE_RGB: [number, number, number] = [0x1A, 0x2E, 0x2C];

// ─── View ─────────────────────────────────────────────────────────

export interface ViewRiver {
  d: string;
  width: number;
}

export interface TerrainView {
  cols: number;
  rows: number;
  /** RGBA raster at (cols × rows): hypsometric fill × hillshade. */
  rgba: Uint8ClampedArray;
  contours: ContourPath[];
  rivers: ViewRiver[];
  forestDots: { x: number; y: number }[];
  trails: string[];
}

export function generateView(
  world: World, noise: NoiseFunction2D,
  wx0: number, wy0: number, vpW: number, vpH: number,
): TerrainView {
  const cols = VIEW_RES;
  const rows = Math.round(VIEW_RES * (vpH / vpW));
  const cellW = vpW / (cols - 1);
  const cellH = vpH / (rows - 1);
  const n = cols * rows;

  // ── Sample world → view grid, add fine detail on land ────────
  const grid = new Float32Array(n);
  const lake = new Uint8Array(n);
  const flow = new Float32Array(n);
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const wx = wx0 + gx * cellW, wy = wy0 + gy * cellH;
      const fx = (wx - world.ox) / world.cell, fy = (wy - world.oy) / world.cell;
      const i = gy * cols + gx;
      let e = sampleBicubic(world.surface, world.cols, world.rows, fx, fy);
      lake[i] = sampleNearest(world.lakes, world.cols, world.rows, fx, fy);
      flow[i] = sampleNearest(world.flow, world.cols, world.rows, fx, fy);
      if (!lake[i] && e > WATER_SHALLOW + 0.01 && flow[i] < RIVER_FLOW_MIN * 0.5) {
        const d = (fBm(noise, wx + 9000, wy - 9000, 2, DETAIL_SCALE) - 0.5) * 2 * DETAIL_AMP;
        // fade detail in just above the waterline so the coast stays clean
        e += d * Math.min(1, (e - WATER_SHALLOW) / 0.04);
      }
      grid[i] = e;
    }
  }

  // ── Raster: fill × hillshade ─────────────────────────────────
  const shade = computeHillshade(grid, cols, rows);
  const rgba = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    const [r, g, b] = lake[i] ? LAKE_RGB : elevationRGB(grid[i]);
    const s = shade[i];
    // Darken below 0.5, warm-lighten above (same curve as the old overlay)
    let rr = r, gg = g, bb = b;
    if (s < 0.5) {
      const k = 1 - (0.5 - s) * 0.35;
      rr *= k; gg *= k; bb *= k;
    } else {
      const a = (s - 0.5) * 0.2;
      rr += (255 - rr) * a; gg += (248 - gg) * a; bb += (230 - bb) * a;
    }
    rgba[i * 4] = rr; rgba[i * 4 + 1] = gg; rgba[i * 4 + 2] = bb; rgba[i * 4 + 3] = 255;
  }

  const cellAt = (px: number, py: number) => {
    const gx = Math.min(cols - 1, Math.max(0, Math.floor(px / cellW)));
    const gy = Math.min(rows - 1, Math.max(0, Math.floor(py / cellH)));
    return gy * cols + gx;
  };

  // ── Contours ─────────────────────────────────────────────────
  const contours = contoursFromGrid(grid, cols, rows, cellW, cellH);

  // ── Rivers: clip world rivers to viewport, convert to view px ─
  // The view coastline is bicubic-sampled and detail-perturbed, so it does
  // not exactly match the world grid: drop river points that fall in water
  // here (allowing one point in, so the mouth meets the shore).
  const margin = 8;
  const rivers: ViewRiver[] = [];
  const inWater = (px: number, py: number) => {
    if (px < 0 || py < 0 || px >= vpW || py >= vpH) return false;
    const i = cellAt(px, py);
    return grid[i] < WATER_SHALLOW || lake[i] === 1;
  };
  for (const r of world.rivers) {
    if (r.maxX < wx0 - margin || r.minX > wx0 + vpW + margin) continue;
    if (r.maxY < wy0 - margin || r.minY > wy0 + vpH + margin) continue;
    let d = "", run = 0, prevWet = false;
    for (let k = 0; k < r.pts.length; k += 2) {
      const px = r.pts[k] - wx0, py = r.pts[k + 1] - wy0;
      const wet = inWater(px, py);
      if (wet && prevWet) { run = 0; prevWet = true; continue; }
      d += `${run === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`;
      run++;
      prevWet = wet;
    }
    if (d.includes("L")) rivers.push({ d, width: r.width });
  }

  // ── Forest stipple (hash-seeded by world cell → stable under panning)
  const forestDots: { x: number; y: number }[] = [];
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const i = gy * cols + gx;
      const e = grid[i];
      if (e < FOREST_MIN || e > FOREST_MAX || lake[i] || flow[i] >= RIVER_FLOW_MIN) continue;
      const cx = Math.floor((wx0 + gx * cellW) / 4), cy = Math.floor((wy0 + gy * cellH) / 4);
      const density = 1 - Math.abs(e - 0.455) / 0.13;
      const r0 = hash2(cx, cy, 1);
      const count = r0 < density * 0.35 ? (hash2(cx, cy, 2) < 0.25 ? 2 : 1) : 0;
      for (let d = 0; d < count; d++) {
        forestDots.push({
          x: gx * cellW + hash2(cx, cy, 3 + d * 2) * cellW,
          y: gy * cellH + hash2(cx, cy, 4 + d * 2) * cellH,
        });
      }
    }
  }

  // ── Trails: contour-following walks (seeded per view origin) ──
  const rng = seedToRng(`${world.seed}:trails:${Math.round(wx0)}:${Math.round(wy0)}`);
  const elevAt = (px: number, py: number) => grid[cellAt(px, py)];
  const isWet = (px: number, py: number) => {
    const i = cellAt(px, py);
    return grid[i] < WATER_SHALLOW + 0.02 || lake[i] === 1 || flow[i] >= RIVER_FLOW_MIN;
  };

  const trails: string[] = [];
  const STEP = cellW * 0.9;
  for (let ti = 0; ti < 4; ti++) {
    let px = -1, py = -1;
    for (let attempt = 0; attempt < 200; attempt++) {
      const x = rng() * vpW, y = rng() * vpH;
      const e = elevAt(x, y);
      if (e >= TRAIL_MIN && e <= TRAIL_MAX && !isWet(x, y)) { px = x; py = y; break; }
    }
    if (px < 0) continue;
    const clockwise = ti % 2 === 0;
    const pts: [number, number][] = [];
    for (let step = 0; step < 100; step++) {
      pts.push([px, py]);
      const gx = elevAt(px + cellW, py) - elevAt(px - cellW, py);
      const gy = elevAt(px, py + cellH) - elevAt(px, py - cellH);
      const gLen = Math.sqrt(gx * gx + gy * gy) || 1;
      const perpX = clockwise ? -gy / gLen : gy / gLen;
      const perpY = clockwise ? gx / gLen : -gx / gLen;
      const angle = (rng() - 0.5) * 0.3;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const dirX = perpX * cos - perpY * sin, dirY = perpX * sin + perpY * cos;
      let nx = px + dirX * STEP, ny = py + dirY * STEP;
      if (nx < 3 || nx > vpW - 3 || ny < 3 || ny > vpH - 3) break;
      if (isWet(nx, ny) || isWet((px + nx) / 2, (py + ny) / 2)) {
        nx = px - dirX * STEP; ny = py - dirY * STEP;
        if (nx < 3 || nx > vpW - 3 || ny < 3 || ny > vpH - 3) break;
        if (isWet(nx, ny) || isWet((px + nx) / 2, (py + ny) / 2)) break;
      }
      px = nx; py = ny;
    }
    if (pts.length >= 10) trails.push(ptsToPath(pts));
  }

  return { cols, rows, rgba, contours, rivers, forestDots, trails };
}

// ─── Utility ──────────────────────────────────────────────────────

function chaikin(pts: [number, number][], iterations = 2, closed = false): [number, number][] {
  for (let iter = 0; iter < iterations; iter++) {
    const next: [number, number][] = closed ? [] : [pts[0]];
    const m = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < m; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
      next.push([0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1]);
      next.push([0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1]);
    }
    if (!closed) next.push(pts[pts.length - 1]);
    pts = next;
  }
  return pts;
}

/** Laplacian smoothing of an open polyline; endpoints stay fixed. */
function relax(pts: [number, number][], passes: number): [number, number][] {
  let cur = pts;
  for (let p = 0; p < passes; p++) {
    const next: [number, number][] = cur.map((pt) => [pt[0], pt[1]]);
    for (let i = 1; i < cur.length - 1; i++) {
      next[i] = [
        (cur[i - 1][0] + cur[i][0] * 2 + cur[i + 1][0]) / 4,
        (cur[i - 1][1] + cur[i][1] * 2 + cur[i + 1][1]) / 4,
      ];
    }
    cur = next;
  }
  return cur;
}

function ptsToPath(pts: [number, number][]): string {
  return pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
}
