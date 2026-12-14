"use client";

/**
 * React hook that runs terrain generation in a Web Worker.
 * Returns the latest completed view; `pending` is true while the view
 * shown does not yet match the requested (seed, wx0, wy0, vpW, vpH).
 */
import { useEffect, useRef, useState } from "react";
import type { TerrainView } from "@/lib/terrain";
import type { ViewRequest, ViewResponse } from "@/workers/terrain.worker";

type Key = string;
const keyOf = (seed: string, wx0: number, wy0: number, vpW: number, vpH: number): Key =>
  `${seed}|${wx0}|${wy0}|${vpW}|${vpH}`;

export function useTerrainView(
  seed: string, wx0: number, wy0: number, vpW: number, vpH: number,
): { view: TerrainView | null; pending: boolean } {
  const workerRef = useRef<Worker | null>(null);
  const [result, setResult] = useState<{ key: Key; view: TerrainView } | null>(null);
  const wanted = keyOf(seed, wx0, wy0, vpW, vpH);

  useEffect(() => {
    const worker = new Worker(new URL("../workers/terrain.worker.ts", import.meta.url));
    workerRef.current = worker;
    worker.onmessage = (ev: MessageEvent<ViewResponse>) => {
      setResult({ key: ev.data.id, view: ev.data.view });
    };
    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const worker = workerRef.current;
    if (!worker) return;
    const req: ViewRequest = { type: "view", id: wanted, seed, wx0, wy0, vpW, vpH };
    worker.postMessage(req);
  }, [wanted, seed, wx0, wy0, vpW, vpH]);

  return { view: result?.view ?? null, pending: result?.key !== wanted };
}
