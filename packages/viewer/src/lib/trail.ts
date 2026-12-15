/**
 * Trail utilities — deterministic positioning, DID word seeds,
 * dry-land marker placement, and path generation for the 4000×4000
 * pannable cairn landscape.
 */
import type { World } from "./terrain";

const CANVAS_SIZE = 4000;
const PADDING = 400; // keep initial marker hashes away from world edges
const USABLE_SIZE = CANVAS_SIZE - PADDING * 2;
const DRY_LAND_EDGE_MARGIN = 32;

/** Sea level threshold matching terrain.ts WATER_SHALLOW. */
export const WATER_SHALLOW = 0.26;

export type TrailMarkerKind = "mine" | "visited" | "discoverable";

/**
 * Clean resolved marker input passed from page.tsx to TrailMap.
 * Coordinates are resolved in the terrain worker against the active seed.
 */
export interface TrailMarkerInput {
  uri: string;
  title: string;
  href: string;
  kind: TrailMarkerKind;
  handle?: string;
  name?: string;
  /** ISO date string of most recent interaction (visit or creation) */
  lastActivity?: string;
}

export interface CairnMarker {
  uri: string;
  name: string;
  title: string;
  type?: string;
  handle: string;
  relation: TrailMarkerKind;
  href?: string;
  x: number;
  y: number;
  /** ISO date string of most recent interaction (visit or creation) */
  lastActivity?: string;
}

// Curated nature & topography word lists (64 words each → 262,144 combinations).
// Distinct pools prevent repeated words in a single seed (e.g. "moss-hollow-ridge").
const SEED_WORDS_A = [
  "alder", "amber", "ash", "aspen", "bark", "basalt", "birch", "bracken",
  "briar", "cedar", "chalk", "cinder", "clay", "clover", "copper", "cypress",
  "dew", "drift", "dusk", "elder", "elm", "ember", "fern", "flint",
  "fog", "frost", "granite", "hazel", "heather", "hemlock", "ivy", "jasper",
  "juniper", "larch", "laurel", "lichen", "linden", "loam", "maple", "mist",
  "moss", "nettle", "oak", "ochre", "peat", "pebble", "pine", "quartz",
  "rain", "reed", "rowan", "sage", "shale", "silt", "slate", "sorrel",
  "spruce", "stone", "thistle", "timber", "willow", "wind", "yarrow", "yew",
] as const;

const SEED_WORDS_B = [
  "arroyo", "bank", "basin", "beck", "bend", "bog", "boulder", "branch",
  "brook", "cairn", "canyon", "chasm", "clearing", "cleft", "cliff", "copse",
  "coulee", "cove", "crag", "creek", "crossing", "dale", "dell", "divide",
  "fen", "ford", "glade", "glen", "gorge", "grove", "gully", "heath",
  "hollow", "inlet", "knoll", "ledge", "marsh", "meadow", "mire", "moor",
  "notch", "outcrop", "pass", "pool", "ravine", "reach", "riffle", "run",
  "saddle", "scree", "shoal", "slope", "spring", "step", "stream", "swale",
  "tarn", "terrace", "thicket", "trail", "vale", "wash", "weir", "wood",
] as const;

const SEED_WORDS_C = [
  "arch", "barrens", "bench", "bluff", "brow", "butte", "cape", "col",
  "comb", "cone", "crest", "crown", "downs", "edge", "fall", "fell",
  "field", "firth", "flat", "floor", "gap", "gate", "head", "height",
  "highland", "hill", "horn", "isle", "keep", "kyle", "landing", "line",
  "loch", "lookout", "lowland", "mesa", "mound", "narrows", "neck", "overlook",
  "path", "peak", "pillar", "plain", "point", "promontory", "range", "ridge",
  "rim", "rise", "rock", "scar", "scarp", "shelf", "shoulder", "spire",
  "spur", "summit", "table", "tor", "trace", "upland", "valley", "watch",
] as const;

/**
 * Deterministic 32-bit FNV-1a hash with Murmur3 avalanche finalizer.
 * Well-distributed across similar strings (e.g. nearby DIDs or AT-URIs).
 */
function hash32(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * Derive a deterministic, human-readable 3-word nature/topography seed
 * (e.g. "moss-hollow-ridge") from a permanent ATProto DID.
 */
export function didToWordSeed(did: string): string {
  const key = did.trim() || "cairn";
  const w1 = SEED_WORDS_A[hash32(`${key}:0`) % SEED_WORDS_A.length];
  const w2 = SEED_WORDS_B[hash32(`${key}:1`) % SEED_WORDS_B.length];
  const w3 = SEED_WORDS_C[hash32(`${key}:2`) % SEED_WORDS_C.length];
  return `${w1}-${w2}-${w3}`;
}

/**
 * Generate a fresh random 3-word nature/topography seed for sharing or exploring.
 */
export function randomWordSeed(): string {
  const w1 = SEED_WORDS_A[Math.floor(Math.random() * SEED_WORDS_A.length)];
  const w2 = SEED_WORDS_B[Math.floor(Math.random() * SEED_WORDS_B.length)];
  const w3 = SEED_WORDS_C[Math.floor(Math.random() * SEED_WORDS_C.length)];
  return `${w1}-${w2}-${w3}`;
}

/**
 * Generate deterministic initial (x, y) world coordinates for a cairn URI
 * within a given map seed.
 */
export function uriToCoords(uri: string, seed = ""): { x: number; y: number } {
  const key = seed ? `${seed}\0${uri}` : uri;
  const h1 = hash32(`${key}:x`);
  const h2 = hash32(`${key}:y`);
  const x = PADDING + (h1 % USABLE_SIZE);
  const y = PADDING + (h2 % USABLE_SIZE);
  return { x, y };
}

function clampToCanvas(v: number): number {
  return Math.max(0, Math.min(CANVAS_SIZE, v));
}

function isDryLandCell(
  world: World,
  gx: number,
  gy: number,
  edgeMargin: number,
): boolean {
  if (gx < 0 || gx >= world.cols || gy < 0 || gy >= world.rows) return false;
  const wx = world.ox + gx * world.cell;
  const wy = world.oy + gy * world.cell;
  if (
    wx < edgeMargin ||
    wx > CANVAS_SIZE - edgeMargin ||
    wy < edgeMargin ||
    wy > CANVAS_SIZE - edgeMargin
  ) {
    return false;
  }
  const idx = gy * world.cols + gx;
  if (world.lakes && world.lakes[idx]) return false;
  return world.surface[idx] >= WATER_SHALLOW;
}

/**
 * Snap a world coordinate (x, y) onto the nearest dry-land cell on the
 * world's elevation grid (elevation >= WATER_SHALLOW and not a lake)
 * using an outward spiral search.
 */
export function placeMarkerOnDryLand(
  world: World,
  x: number,
  y: number,
): { x: number; y: number } {
  const clampedX = clampToCanvas(x);
  const clampedY = clampToCanvas(y);
  const gx0 = Math.min(
    world.cols - 1,
    Math.max(0, Math.round((clampedX - world.ox) / world.cell)),
  );
  const gy0 = Math.min(
    world.rows - 1,
    Math.max(0, Math.round((clampedY - world.oy) / world.cell)),
  );

  // Already on dry land — keep exact position
  if (isDryLandCell(world, gx0, gy0, 0)) {
    return { x: clampedX, y: clampedY };
  }

  const maxRadius = Math.max(world.cols, world.rows);

  const searchWithMargin = (edgeMargin: number): { x: number; y: number } | null => {
    for (let radius = 1; radius <= maxRadius; radius++) {
      let bestGx = -1;
      let bestGy = -1;
      let bestDistSq = Infinity;

      const check = (gx: number, gy: number) => {
        if (!isDryLandCell(world, gx, gy, edgeMargin)) return;
        const dx = gx - gx0;
        const dy = gy - gy0;
        const distSq = dx * dx + dy * dy;
        if (distSq < bestDistSq) {
          bestDistSq = distSq;
          bestGx = gx;
          bestGy = gy;
        }
      };

      const minX = gx0 - radius;
      const maxX = gx0 + radius;
      const minY = gy0 - radius;
      const maxY = gy0 + radius;

      // Top & bottom edges of the ring
      for (let gx = minX; gx <= maxX; gx++) {
        check(gx, minY);
        check(gx, maxY);
      }
      // Left & right edges (excluding corners already checked)
      for (let gy = minY + 1; gy <= maxY - 1; gy++) {
        check(minX, gy);
        check(maxX, gy);
      }

      if (bestGx >= 0) {
        return {
          x: clampToCanvas(world.ox + bestGx * world.cell),
          y: clampToCanvas(world.oy + bestGy * world.cell),
        };
      }
    }
    return null;
  };

  return (
    searchWithMargin(DRY_LAND_EDGE_MARGIN) ??
    searchWithMargin(0) ??
    { x: clampedX, y: clampedY }
  );
}

/**
 * Generate an SVG path string connecting points in order.
 * Uses quadratic bezier curves for a natural winding trail feel.
 */
export function generateTrailPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  let d = `M ${points[0].x} ${points[0].y}`;

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    // Control point is the midpoint, offset slightly for a gentle curve
    const mx = (prev.x + curr.x) / 2;
    const my = (prev.y + curr.y) / 2;
    d += ` Q ${mx + (i % 2 === 0 ? 30 : -30)} ${my + (i % 2 === 0 ? -20 : 20)}, ${curr.x} ${curr.y}`;
  }

  return d;
}

/**
 * Find the center point to start the viewport on.
 * Prioritizes the user's own / visited cairns (most recent activity first),
 * falling back to discoverable cairns, then the world center.
 */
export function getStartingCenter(
  markers: readonly {
    x: number;
    y: number;
    lastActivity?: string;
    kind?: TrailMarkerKind;
    relation?: TrailMarkerKind;
  }[],
): { x: number; y: number } {
  if (markers.length === 0) {
    return { x: CANVAS_SIZE / 2, y: CANVAS_SIZE / 2 };
  }

  const personal = markers.filter((m) => {
    const k = m.kind ?? m.relation;
    return k === "mine" || k === "visited";
  });
  const pool = personal.length > 0 ? personal : markers;

  // Find most recently active marker in pool
  const withActivity = pool
    .filter((m) => m.lastActivity)
    .sort((a, b) => (b.lastActivity ?? "").localeCompare(a.lastActivity ?? ""));

  if (withActivity.length > 0) {
    return { x: withActivity[0].x, y: withActivity[0].y };
  }

  // Fall back to centroid of pool
  const avgX = pool.reduce((sum, m) => sum + m.x, 0) / pool.length;
  const avgY = pool.reduce((sum, m) => sum + m.y, 0) / pool.length;
  return { x: avgX, y: avgY };
}

export const TRAIL_CANVAS_SIZE = CANVAS_SIZE;
