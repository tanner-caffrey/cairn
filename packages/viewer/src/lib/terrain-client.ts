"use client";

/**
 * React hooks that run terrain generation and dry-land marker placement
 * in a single shared Web Worker so the World for `seed` is never duplicated.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TerrainView } from "@/lib/terrain";
import type {
  MarkerCoord,
  PlaceRequest,
  TerrainWorkerRequest,
  TerrainWorkerResponse,
  ViewRequest,
} from "@/workers/terrain.worker";

type Key = string;
const viewKeyOf = (
  seed: string,
  wx0: number,
  wy0: number,
  vpW: number,
  vpH: number,
): Key => `${seed}|${wx0}|${wy0}|${vpW}|${vpH}`;

export interface RenderedTerrainView {
  key: Key;
  seed: string;
  wx0: number;
  wy0: number;
  vpW: number;
  vpH: number;
  view: TerrainView;
}

export interface TerrainWorkerHandle {
  postMessage: (req: TerrainWorkerRequest) => void;
  subscribe: (listener: (msg: TerrainWorkerResponse) => void) => () => void;
  positions: Record<string, MarkerCoord>;
  positionsSeed: string | null;
  placing: boolean;
}

export interface UseTerrainViewOptions {
  /** Marker URIs to resolve onto dry land for the active seed */
  markerUris?: readonly string[];
  /** When false, defers requesting a terrain view until ready. Defaults to true. */
  requestView?: boolean;
}

export interface UseTerrainViewResult {
  view: TerrainView | null;
  rendered: RenderedTerrainView | null;
  pending: boolean;
  positions: Record<string, MarkerCoord>;
  positionsSeed: string | null;
  placing: boolean;
}

const EMPTY_POSITIONS: Record<string, MarkerCoord> = {};

/**
 * Owns a single Terrain Web Worker instance and resolves dry-land marker
 * positions for the active seed against the worker's cached World.
 */
export function useTerrainWorker(
  seed: string,
  markerUris: readonly string[] = [],
): TerrainWorkerHandle {
  const workerRef = useRef<Worker | null>(null);
  const listenersRef = useRef<Set<(msg: TerrainWorkerResponse) => void>>(
    new Set(),
  );
  const latestPlaceKeyRef = useRef<string | null>(null);

  const [placed, setPlaced] = useState<{
    key: string;
    seed: string;
    positions: Record<string, MarkerCoord>;
  } | null>(null);

  const markerUrisKey = useMemo(
    () => (markerUris.length > 0 ? markerUris.join("\0") : ""),
    [markerUris],
  );
  const wantedPlaceKey = markerUrisKey ? `${seed}|${markerUrisKey}` : null;

  useEffect(() => {
    const worker = new Worker(
      new URL("../workers/terrain.worker.ts", import.meta.url),
    );
    workerRef.current = worker;

    worker.onmessage = (ev: MessageEvent<TerrainWorkerResponse>) => {
      const msg = ev.data;
      if (msg.type === "place") {
        if (msg.id === latestPlaceKeyRef.current) {
          setPlaced({ key: msg.id, seed: msg.seed, positions: msg.positions });
        }
      } else if (
        msg.type === "view" &&
        msg.positions &&
        latestPlaceKeyRef.current
      ) {
        setPlaced({
          key: latestPlaceKeyRef.current,
          seed: msg.seed,
          positions: msg.positions,
        });
      }

      for (const listener of listenersRef.current) {
        listener(msg);
      }
    };

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  useEffect(() => {
    latestPlaceKeyRef.current = wantedPlaceKey;
    if (!wantedPlaceKey || !markerUrisKey) return;
    const worker = workerRef.current;
    if (!worker) return;
    const req: PlaceRequest = {
      type: "place",
      id: wantedPlaceKey,
      seed,
      uris: markerUrisKey.split("\0"),
    };
    worker.postMessage(req);
  }, [seed, markerUrisKey, wantedPlaceKey]);

  const postMessage = useCallback((req: TerrainWorkerRequest) => {
    workerRef.current?.postMessage(req);
  }, []);

  const subscribe = useCallback(
    (listener: (msg: TerrainWorkerResponse) => void) => {
      listenersRef.current.add(listener);
      return () => {
        listenersRef.current.delete(listener);
      };
    },
    [],
  );

  const hasMarkers = markerUrisKey.length > 0;
  const positions =
    hasMarkers && placed?.key === wantedPlaceKey
      ? placed.positions
      : EMPTY_POSITIONS;
  const positionsSeed = hasMarkers
    ? placed?.key === wantedPlaceKey
      ? placed.seed
      : null
    : seed;
  const placing = hasMarkers && placed?.key !== wantedPlaceKey;

  return {
    postMessage,
    subscribe,
    positions,
    positionsSeed,
    placing,
  };
}

/**
 * Requests rendered terrain views from an existing TerrainWorkerHandle.
 */
export function useTerrainWorkerView(
  handle: Pick<TerrainWorkerHandle, "postMessage" | "subscribe">,
  seed: string,
  wx0: number,
  wy0: number,
  vpW: number,
  vpH: number,
  enabled = true,
): { view: TerrainView | null; rendered: RenderedTerrainView | null; pending: boolean } {
  const { postMessage, subscribe } = handle;
  const latestSeedRef = useRef(seed);
  const [rendered, setRendered] = useState<RenderedTerrainView | null>(null);
  const wantedViewKey = viewKeyOf(seed, wx0, wy0, vpW, vpH);

  useEffect(() => {
    latestSeedRef.current = seed;
  }, [seed]);

  useEffect(() => {
    return subscribe((msg) => {
      if (msg.type !== "view") return;
      if (msg.seed !== latestSeedRef.current) return;
      setRendered({
        key: msg.id,
        seed: msg.seed,
        wx0: msg.wx0,
        wy0: msg.wy0,
        vpW: msg.vpW,
        vpH: msg.vpH,
        view: msg.view,
      });
    });
  }, [subscribe]);

  useEffect(() => {
    if (!enabled) return;
    const req: ViewRequest = {
      type: "view",
      id: wantedViewKey,
      seed,
      wx0,
      wy0,
      vpW,
      vpH,
    };
    postMessage(req);
  }, [enabled, postMessage, wantedViewKey, seed, wx0, wy0, vpW, vpH]);

  const pending = !enabled || rendered?.key !== wantedViewKey;

  return {
    view: rendered?.view ?? null,
    rendered,
    pending,
  };
}

/**
 * Combined convenience hook for standalone callers that know their viewport
 * origin up front.
 */
export function useTerrainView(
  seed: string,
  wx0: number,
  wy0: number,
  vpW: number,
  vpH: number,
  options?: UseTerrainViewOptions,
): UseTerrainViewResult {
  const worker = useTerrainWorker(seed, options?.markerUris);
  const { view, rendered, pending } = useTerrainWorkerView(
    worker,
    seed,
    wx0,
    wy0,
    vpW,
    vpH,
    options?.requestView ?? true,
  );

  return {
    view,
    rendered,
    pending,
    positions: worker.positions,
    positionsSeed: worker.positionsSeed,
    placing: worker.placing,
  };
}
