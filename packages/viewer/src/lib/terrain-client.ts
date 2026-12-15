/**
 * Client wrapper for the Terrain Web Worker.
 * Shares a single Worker instance per TrailMap so the generated World
 * for `seed` is cached off the main thread across marker placement and
 * viewport pan renders.
 */
import type { TerrainView } from './terrain';
import type {
	MarkerCoord,
	PlaceRequest,
	TerrainWorkerRequest,
	TerrainWorkerResponse,
	ViewRequest
} from '../workers/terrain.worker';

export type { MarkerCoord, TerrainWorkerRequest, TerrainWorkerResponse };

export interface RenderedTerrainView {
	key: string;
	seed: string;
	wx0: number;
	wy0: number;
	vpW: number;
	vpH: number;
	view: TerrainView;
}

export function terrainViewKey(
	seed: string,
	wx0: number,
	wy0: number,
	vpW: number,
	vpH: number
): string {
	return `${seed}|${wx0}|${wy0}|${vpW}|${vpH}`;
}

export function terrainPlaceKey(seed: string, uris: readonly string[]): string {
	return `${seed}|${uris.join('\0')}`;
}

export interface TerrainClient {
	placeMarkers: (seed: string, uris: readonly string[]) => string;
	requestView: (
		seed: string,
		wx0: number,
		wy0: number,
		vpW: number,
		vpH: number,
		markerUris?: readonly string[]
	) => string;
	subscribe: (listener: (msg: TerrainWorkerResponse) => void) => () => void;
	destroy: () => void;
}

export function createTerrainClient(): TerrainClient {
	const worker = new Worker(new URL('../workers/terrain.worker.ts', import.meta.url), {
		type: 'module'
	});
	const listeners = new Set<(msg: TerrainWorkerResponse) => void>();

	worker.onmessage = (ev: MessageEvent<TerrainWorkerResponse>) => {
		for (const listener of listeners) {
			listener(ev.data);
		}
	};

	return {
		placeMarkers(seed: string, uris: readonly string[]): string {
			const id = terrainPlaceKey(seed, uris);
			const req: PlaceRequest = {
				type: 'place',
				id,
				seed,
				uris: [...uris]
			};
			worker.postMessage(req);
			return id;
		},

		requestView(
			seed: string,
			wx0: number,
			wy0: number,
			vpW: number,
			vpH: number,
			markerUris?: readonly string[]
		): string {
			const id = terrainViewKey(seed, wx0, wy0, vpW, vpH);
			const req: ViewRequest = {
				type: 'view',
				id,
				seed,
				wx0,
				wy0,
				vpW,
				vpH,
				...(markerUris ? { markerUris: [...markerUris] } : {})
			};
			worker.postMessage(req);
			return id;
		},

		subscribe(listener: (msg: TerrainWorkerResponse) => void): () => void {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},

		destroy(): void {
			listeners.clear();
			worker.terminate();
		}
	};
}
