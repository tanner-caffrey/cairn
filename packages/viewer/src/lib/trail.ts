/**
 * Trail utilities — deterministic positioning and path generation
 * for the pannable 2D cairn landscape.
 */

const CANVAS_SIZE = 4000;
const PADDING = 400; // keep markers away from edges
const USABLE_SIZE = CANVAS_SIZE - PADDING * 2;

export interface CairnMarker {
  uri: string;
  name: string;
  title: string;
  type: string;
  handle: string;
  relation: "mine" | "visited" | "discoverable";
  x: number;
  y: number;
  /** ISO date string of most recent interaction (visit or creation) */
  lastActivity?: string;
}

/**
 * Simple deterministic hash for a string → number.
 * Not cryptographic — just needs to be stable and well-distributed.
 */
function hashString(str: string): number {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

/**
 * Generate stable (x, y) coordinates for a cairn URI.
 * Same URI always maps to the same position on the canvas.
 */
export function uriToCoords(uri: string): { x: number; y: number } {
  const h1 = hashString(uri);
  const h2 = hashString(uri + ":y");
  const x = PADDING + (h1 % USABLE_SIZE);
  const y = PADDING + (h2 % USABLE_SIZE);
  return { x, y };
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
 * Prioritizes most recent activity, falls back to center of all markers.
 */
export function getStartingCenter(markers: CairnMarker[]): { x: number; y: number } {
  if (markers.length === 0) {
    return { x: CANVAS_SIZE / 2, y: CANVAS_SIZE / 2 };
  }

  // Find most recently active marker
  const withActivity = markers
    .filter((m) => m.lastActivity)
    .sort((a, b) => (b.lastActivity ?? "").localeCompare(a.lastActivity ?? ""));

  if (withActivity.length > 0) {
    return { x: withActivity[0].x, y: withActivity[0].y };
  }

  // Fall back to centroid of all markers
  const avgX = markers.reduce((sum, m) => sum + m.x, 0) / markers.length;
  const avgY = markers.reduce((sum, m) => sum + m.y, 0) / markers.length;
  return { x: avgX, y: avgY };
}

export const TRAIL_CANVAS_SIZE = CANVAS_SIZE;
