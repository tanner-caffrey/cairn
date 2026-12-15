/**
 * Terrain Web Worker. Owns the World for the current seed and answers
 * view and dry-land marker placement requests off the main thread.
 */
import { generateWorld, generateView, createTerrainNoise } from "../lib/terrain";
import type { World, TerrainView } from "../lib/terrain";
import { uriToCoords, placeMarkerOnDryLand } from "../lib/trail";
import type { NoiseFunction2D } from "simplex-noise";

export interface MarkerCoord {
  x: number;
  y: number;
}

export interface ViewRequest {
  type: "view";
  id: string;
  seed: string;
  wx0: number;
  wy0: number;
  vpW: number;
  vpH: number;
  /** Optional marker URIs to snap onto dry land for this seed */
  markerUris?: string[];
}

export interface PlaceRequest {
  type: "place";
  id: string;
  seed: string;
  uris: string[];
}

export type TerrainWorkerRequest = ViewRequest | PlaceRequest;

export interface ViewResponse {
  type: "view";
  id: string;
  seed: string;
  wx0: number;
  wy0: number;
  vpW: number;
  vpH: number;
  view: TerrainView;
  positions?: Record<string, MarkerCoord>;
}

export interface PlaceResponse {
  type: "place";
  id: string;
  seed: string;
  positions: Record<string, MarkerCoord>;
}

export type TerrainWorkerResponse = ViewResponse | PlaceResponse;

let world: World | null = null;
let noise: NoiseFunction2D | null = null;

function ensureWorld(seed: string): { world: World; noise: NoiseFunction2D } {
  if (!world || !noise || world.seed !== seed) {
    world = generateWorld(seed);
    noise = createTerrainNoise(seed);
  }
  return { world, noise };
}

function resolveMarkerPositions(
  currentWorld: World,
  seed: string,
  uris: string[],
): Record<string, MarkerCoord> {
  const positions: Record<string, MarkerCoord> = {};
  for (const uri of uris) {
    const initial = uriToCoords(uri, seed);
    positions[uri] = placeMarkerOnDryLand(currentWorld, initial.x, initial.y);
  }
  return positions;
}

self.onmessage = (ev: MessageEvent<TerrainWorkerRequest>) => {
  const msg = ev.data;

  if (msg.type === "place") {
    const { world: currentWorld } = ensureWorld(msg.seed);
    const positions = resolveMarkerPositions(currentWorld, msg.seed, msg.uris);
    const res: PlaceResponse = {
      type: "place",
      id: msg.id,
      seed: msg.seed,
      positions,
    };
    (self as unknown as Worker).postMessage(res);
    return;
  }

  if (msg.type === "view") {
    const { world: currentWorld, noise: currentNoise } = ensureWorld(msg.seed);
    const view = generateView(
      currentWorld,
      currentNoise,
      msg.wx0,
      msg.wy0,
      msg.vpW,
      msg.vpH,
    );
    const positions = msg.markerUris
      ? resolveMarkerPositions(currentWorld, msg.seed, msg.markerUris)
      : undefined;
    const res: ViewResponse = {
      type: "view",
      id: msg.id,
      seed: msg.seed,
      wx0: msg.wx0,
      wy0: msg.wy0,
      vpW: msg.vpW,
      vpH: msg.vpH,
      view,
      positions,
    };
    (self as unknown as Worker).postMessage(res, [view.rgba.buffer]);
  }
};
