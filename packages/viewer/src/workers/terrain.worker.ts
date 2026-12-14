/**
 * Terrain Web Worker. Owns the World for the current seed and answers
 * view requests off the main thread.
 */
import { generateWorld, generateView, createTerrainNoise } from "@/lib/terrain";
import type { World, TerrainView } from "@/lib/terrain";
import type { NoiseFunction2D } from "simplex-noise";

export interface ViewRequest {
  type: "view";
  id: string;
  seed: string;
  wx0: number;
  wy0: number;
  vpW: number;
  vpH: number;
}

export interface ViewResponse {
  type: "view";
  id: string;
  seed: string;
  view: TerrainView;
}

let world: World | null = null;
let noise: NoiseFunction2D | null = null;

self.onmessage = (ev: MessageEvent<ViewRequest>) => {
  const msg = ev.data;
  if (msg.type !== "view") return;

  if (!world || world.seed !== msg.seed) {
    world = generateWorld(msg.seed);
    noise = createTerrainNoise(msg.seed);
  }

  const view = generateView(world, noise!, msg.wx0, msg.wy0, msg.vpW, msg.vpH);
  const res: ViewResponse = { type: "view", id: msg.id, seed: msg.seed, view };
  (self as unknown as Worker).postMessage(res, [view.rgba.buffer]);
};
