<script lang="ts">
	import { onMount } from 'svelte';
	import type { CairnMarker, TrailMarkerInput, TrailMarkerKind } from '$lib/trail';
	import {
		TRAIL_CANVAS_SIZE,
		getStartingCenter,
		randomWordSeed,
		uriToCoords
	} from '$lib/trail';
	import {
		createTerrainClient,
		terrainPlaceKey,
		terrainViewKey,
		type MarkerCoord,
		type RenderedTerrainView,
		type TerrainClient
	} from '$lib/terrain-client';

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

	const SEED_STORAGE_KEY = 'cairn:trail-seed';
	const FALLBACK_SEED = 'moss-hollow-ridge';

	const MARKER_GLYPH: Record<TrailMarkerKind, string> = {
		mine: '◆',
		visited: '◇',
		discoverable: '✦'
	};

	const KIND_PRIORITY: Record<TrailMarkerKind, number> = {
		mine: 0,
		visited: 1,
		discoverable: 2
	};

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

	interface Props {
		ownMarkers?: TrailMarkerInput[];
		visitedMarkers?: TrailMarkerInput[];
		discoverableMarkers?: TrailMarkerInput[];
		markers?: CairnMarker[];
		currentCharm?: { symbol: string; text: string } | null;
		defaultSeed?: string;
		seed?: string;
	}

	let {
		ownMarkers,
		visitedMarkers,
		discoverableMarkers,
		markers,
		currentCharm = null,
		defaultSeed,
		seed
	}: Props = $props();

	let homeSeed = $derived((defaultSeed ?? seed ?? FALLBACK_SEED).trim() || FALLBACK_SEED);
	let seedOverride = $state<string | null>(null);
	let activeSeed = $derived(seedOverride ?? homeSeed);

	// Draft input value; null means reflect activeSeed
	let draftSeed = $state<string | null>(null);
	let seedInputValue = $derived(draftSeed ?? activeSeed);

	function clampCamX(x: number): number {
		return Math.max(0, Math.min(MAX_CAM_X, x));
	}

	function clampCamY(y: number): number {
		return Math.max(0, Math.min(MAX_CAM_Y, y));
	}

	function readClientSeedOverride(): string | null {
		if (typeof window === 'undefined') return null;
		const params = new URLSearchParams(window.location.search);
		const urlSeed = params.get('seed')?.trim();
		if (urlSeed) return urlSeed;
		try {
			const stored = window.localStorage.getItem(SEED_STORAGE_KEY)?.trim();
			if (stored) return stored;
		} catch {
			// Ignore storage access errors
		}
		return null;
	}

	function applySeed(nextRaw: string) {
		const next = nextRaw.trim();
		if (!next) return;
		if (typeof window !== 'undefined') {
			const url = new URL(window.location.href);
			if (next === homeSeed) {
				url.searchParams.delete('seed');
				try {
					window.localStorage.removeItem(SEED_STORAGE_KEY);
				} catch {
					// Ignore storage errors
				}
			} else {
				url.searchParams.set('seed', next);
				try {
					window.localStorage.setItem(SEED_STORAGE_KEY, next);
				} catch {
					// Ignore storage errors
				}
			}
			window.history.replaceState(null, '', url.pathname + url.search + url.hash);
		}
		seedOverride = next === homeSeed ? null : next;
		draftSeed = null;
	}

	// Normalize & deduplicate markers with priority mine > visited > discoverable
	let normalizedMarkers = $derived.by<NormalizedMarker[]>(() => {
		const byUri: Record<string, NormalizedMarker> = {};
		const insert = (item: NormalizedMarker) => {
			const existing = byUri[item.uri];
			if (!existing || KIND_PRIORITY[item.kind] < KIND_PRIORITY[existing.kind]) {
				byUri[item.uri] = item;
			}
		};

		if (ownMarkers) {
			for (const m of ownMarkers) {
				insert({
					uri: m.uri,
					title: m.title,
					href: m.href,
					kind: 'mine',
					lastActivity: m.lastActivity
				});
			}
		}
		if (visitedMarkers) {
			for (const m of visitedMarkers) {
				insert({
					uri: m.uri,
					title: m.title,
					href: m.href,
					kind: 'visited',
					lastActivity: m.lastActivity
				});
			}
		}
		if (discoverableMarkers) {
			for (const m of discoverableMarkers) {
				insert({
					uri: m.uri,
					title: m.title,
					href: m.href,
					kind: 'discoverable',
					lastActivity: m.lastActivity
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
					lastActivity: m.lastActivity
				});
			}
		}

		return Object.values(byUri);
	});

	let markerUris = $derived(normalizedMarkers.map((m) => m.uri));
	let wantedPlaceKey = $derived(
		markerUris.length > 0 ? terrainPlaceKey(activeSeed, markerUris) : null
	);

	// Worker-resolved state
	let client = $state<TerrainClient | null>(null);
	let placed = $state<{
		key: string;
		seed: string;
		positions: Record<string, MarkerCoord>;
	} | null>(null);
	let rendered = $state<RenderedTerrainView | null>(null);

	let latestPlaceKey: string | null = null;
	let latestSeed = '';

	let positions = $derived(
		wantedPlaceKey && placed?.key === wantedPlaceKey ? placed.positions : {}
	);
	let placing = $derived(Boolean(wantedPlaceKey && placed?.key !== wantedPlaceKey));
	let positionsReady = $derived(
		markerUris.length === 0 || (placed !== null && placed.key === wantedPlaceKey)
	);

	let resolvedMarkers = $derived<ResolvedMarker[]>(
		normalizedMarkers.map((m) => {
			const placedPos = positions[m.uri];
			const coords = placedPos ?? uriToCoords(m.uri, activeSeed);
			return { ...m, x: coords.x, y: coords.y };
		})
	);

	let homeCenter = $derived(getStartingCenter(resolvedMarkers));
	let homeOrigin = $derived({
		x: clampCamX(homeCenter.x - VP_W / 2),
		y: clampCamY(homeCenter.y - VP_H / 2)
	});

	// Pan state keyed by activeSeed so seed changes recenter automatically
	let panState = $state<{
		seed: string;
		camX: number;
		camY: number;
		reqX: number;
		reqY: number;
	} | null>(null);
	let isDragging = $state(false);

	let activePan = $derived(panState && panState.seed === activeSeed ? panState : null);
	let camX = $derived(activePan ? activePan.camX : homeOrigin.x);
	let camY = $derived(activePan ? activePan.camY : homeOrigin.y);
	let reqX = $derived(activePan ? activePan.reqX : Math.round(homeOrigin.x));
	let reqY = $derived(activePan ? activePan.reqY : Math.round(homeOrigin.y));

	let isOffCenter = $derived(Math.hypot(camX - homeOrigin.x, camY - homeOrigin.y) > 16);

	let wantedViewKey = $derived(terrainViewKey(activeSeed, reqX, reqY, VP_W, VP_H));
	let view = $derived(rendered?.view ?? null);
	let pending = $derived(!positionsReady || rendered?.key !== wantedViewKey);

	// DOM element refs
	let mapEl = $state<HTMLDivElement | null>(null);
	let canvasEl = $state<HTMLCanvasElement | null>(null);

	// Gesture & animation timers (plain variables — never read in template)
	let dragState: {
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
	} | null = null;
	let justDragged = false;
	let animRaf: number | null = null;
	let throttleTimer: number | null = null;

	function cancelAnimation() {
		if (animRaf !== null && typeof window !== 'undefined') {
			window.cancelAnimationFrame(animRaf);
			animRaf = null;
		}
	}

	function clearThrottleTimer() {
		if (throttleTimer !== null && typeof window !== 'undefined') {
			window.clearTimeout(throttleTimer);
			throttleTimer = null;
		}
	}

	// Mount Web Worker + sync ?seed= / localStorage
	onMount(() => {
		const initialOverride = readClientSeedOverride();
		if (initialOverride && initialOverride !== homeSeed) {
			seedOverride = initialOverride;
		}

		// Keep URL and localStorage aligned on mount
		const params = new URLSearchParams(window.location.search);
		const urlSeed = params.get('seed')?.trim();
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
		} else {
			try {
				const stored = window.localStorage.getItem(SEED_STORAGE_KEY)?.trim();
				if (stored && stored !== homeSeed) {
					const url = new URL(window.location.href);
					url.searchParams.set('seed', stored);
					window.history.replaceState(null, '', url.pathname + url.search + url.hash);
				}
			} catch {
				// Ignore storage errors
			}
		}

		const handleExternalSeedChange = () => {
			const next = readClientSeedOverride();
			seedOverride = next && next !== homeSeed ? next : null;
			draftSeed = null;
		};
		window.addEventListener('popstate', handleExternalSeedChange);
		window.addEventListener('storage', handleExternalSeedChange);

		const terrainClient = createTerrainClient();
		const unsubscribe = terrainClient.subscribe((msg) => {
			if (msg.type === 'place') {
				if (msg.id === latestPlaceKey) {
					placed = { key: msg.id, seed: msg.seed, positions: msg.positions };
				}
				return;
			}
			if (msg.type === 'view') {
				if (msg.seed === latestSeed) {
					rendered = {
						key: msg.id,
						seed: msg.seed,
						wx0: msg.wx0,
						wy0: msg.wy0,
						vpW: msg.vpW,
						vpH: msg.vpH,
						view: msg.view
					};
					if (msg.positions && latestPlaceKey) {
						placed = { key: latestPlaceKey, seed: msg.seed, positions: msg.positions };
					}
				}
			}
		});
		client = terrainClient;

		return () => {
			window.removeEventListener('popstate', handleExternalSeedChange);
			window.removeEventListener('storage', handleExternalSeedChange);
			cancelAnimation();
			clearThrottleTimer();
			unsubscribe();
			terrainClient.destroy();
			client = null;
		};
	});

	// Request dry-land marker placement whenever seed or marker URI list changes
	$effect(() => {
		latestSeed = activeSeed;
		latestPlaceKey = wantedPlaceKey;
		if (!client || !wantedPlaceKey || markerUris.length === 0) return;
		client.placeMarkers(activeSeed, markerUris);
	});

	// Request terrain view once dry-land positions are ready (or on pan settle/throttle)
	$effect(() => {
		if (!client || !positionsReady) return;
		client.requestView(activeSeed, reqX, reqY, VP_W, VP_H);
	});

	// Blit RGBA elevation × hillshade raster to canvas synchronously with rendered view updates
	$effect(() => {
		const currentView = view;
		const canvas = canvasEl;
		if (!canvas || !currentView) return;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		const small = document.createElement('canvas');
		small.width = currentView.cols;
		small.height = currentView.rows;
		const sctx = small.getContext('2d');
		if (!sctx) return;
		sctx.putImageData(
			new ImageData(
				currentView.rgba as Uint8ClampedArray<ArrayBuffer>,
				currentView.cols,
				currentView.rows
			),
			0,
			0
		);
		ctx.imageSmoothingEnabled = true;
		ctx.imageSmoothingQuality = 'high';
		ctx.clearRect(0, 0, VP_W, VP_H);
		ctx.drawImage(small, 0, 0, VP_W, VP_H);
	});

	function panToOrigin(targetX: number, targetY: number) {
		cancelAnimation();
		clearThrottleTimer();
		const clampedX = clampCamX(targetX);
		const clampedY = clampCamY(targetY);
		const targetReqX = Math.round(clampedX);
		const targetReqY = Math.round(clampedY);
		const seedAtStart = activeSeed;

		const startX = camX;
		const startY = camY;
		const dist = Math.hypot(clampedX - startX, clampedY - startY);

		if (dist < 2 || typeof window === 'undefined') {
			panState = {
				seed: seedAtStart,
				camX: clampedX,
				camY: clampedY,
				reqX: targetReqX,
				reqY: targetReqY
			};
			return;
		}

		panState = {
			seed: seedAtStart,
			camX: startX,
			camY: startY,
			reqX: targetReqX,
			reqY: targetReqY
		};

		const startTime = performance.now();
		const step = (now: number) => {
			const t = Math.min(1, (now - startTime) / PAN_ANIMATION_MS);
			const eased = 1 - Math.pow(1 - t, 3);
			panState = {
				seed: seedAtStart,
				camX: startX + (clampedX - startX) * eased,
				camY: startY + (clampedY - startY) * eased,
				reqX: targetReqX,
				reqY: targetReqY
			};

			if (t < 1) {
				animRaf = window.requestAnimationFrame(step);
			} else {
				animRaf = null;
			}
		};

		animRaf = window.requestAnimationFrame(step);
	}

	function panToWorld(worldX: number, worldY: number) {
		panToOrigin(worldX - VP_W / 2, worldY - VP_H / 2);
	}

	function handleRecenter() {
		panToOrigin(homeOrigin.x, homeOrigin.y);
	}

	function handlePointerDown(e: PointerEvent) {
		if (e.button !== 0) return;
		const target = e.target as HTMLElement | null;
		if (target?.closest('button')) return;
		if (!mapEl) return;

		const rect = mapEl.getBoundingClientRect();
		if (rect.width <= 0) return;

		cancelAnimation();
		clearThrottleTimer();

		dragState = {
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
			curCamY: camY
		};
	}

	function handlePointerMove(e: PointerEvent) {
		const drag = dragState;
		if (!drag || drag.pointerId !== e.pointerId) return;

		const dxClient = e.clientX - drag.startClientX;
		const dyClient = e.clientY - drag.startClientY;

		if (!drag.dragging) {
			if (Math.hypot(dxClient, dyClient) < DRAG_THRESHOLD_PX) return;
			drag.dragging = true;
			isDragging = true;
			try {
				mapEl?.setPointerCapture(e.pointerId);
			} catch {
				// Ignore if capture unsupported
			}
		}

		const nextCamX = clampCamX(drag.startCamX - dxClient * drag.scale);
		const nextCamY = clampCamY(drag.startCamY - dyClient * drag.scale);
		drag.curCamX = nextCamX;
		drag.curCamY = nextCamY;

		const now = performance.now();
		const movedFromReq = Math.hypot(nextCamX - drag.lastReqX, nextCamY - drag.lastReqY);

		let nextReqX = drag.lastReqX;
		let nextReqY = drag.lastReqY;
		const seedAtDrag = activeSeed;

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
		} else if (movedFromReq >= DRAG_RENDER_MIN_DELTA && throttleTimer === null) {
			const remaining = Math.max(16, DRAG_RENDER_THROTTLE_MS - (now - drag.lastReqTime));
			throttleTimer = window.setTimeout(() => {
				throttleTimer = null;
				const active = dragState;
				if (!active || !active.dragging) return;
				const settledX = Math.round(active.curCamX);
				const settledY = Math.round(active.curCamY);
				active.lastReqX = settledX;
				active.lastReqY = settledY;
				active.lastReqTime = performance.now();
				panState = {
					seed: seedAtDrag,
					camX: active.curCamX,
					camY: active.curCamY,
					reqX: settledX,
					reqY: settledY
				};
			}, remaining);
		}

		panState = {
			seed: seedAtDrag,
			camX: nextCamX,
			camY: nextCamY,
			reqX: nextReqX,
			reqY: nextReqY
		};
	}

	function finishDrag(e: PointerEvent) {
		const drag = dragState;
		if (!drag || drag.pointerId !== e.pointerId) return;
		dragState = null;
		clearThrottleTimer();

		if (drag.dragging) {
			justDragged = true;
			isDragging = false;
			try {
				if (mapEl?.hasPointerCapture(e.pointerId)) {
					mapEl.releasePointerCapture(e.pointerId);
				}
			} catch {
				// Ignore capture release errors
			}

			panState = {
				seed: activeSeed,
				camX: drag.curCamX,
				camY: drag.curCamY,
				reqX: Math.round(drag.curCamX),
				reqY: Math.round(drag.curCamY)
			};
		}
	}

	function handleClickCapture(e: MouseEvent) {
		if (justDragged) {
			justDragged = false;
			e.preventDefault();
			e.stopPropagation();
		}
	}

	function handleMapKeyDown(e: KeyboardEvent) {
		if (e.target !== mapEl) return;
		let dx = 0;
		let dy = 0;
		if (e.key === 'ArrowLeft') dx = -KEYBOARD_PAN_STEP;
		else if (e.key === 'ArrowRight') dx = KEYBOARD_PAN_STEP;
		else if (e.key === 'ArrowUp') dy = -KEYBOARD_PAN_STEP;
		else if (e.key === 'ArrowDown') dy = KEYBOARD_PAN_STEP;
		else if (e.key === 'Home' || e.key === 'r' || e.key === 'R') {
			e.preventDefault();
			handleRecenter();
			return;
		} else {
			return;
		}

		e.preventDefault();
		panToOrigin(camX + dx, camY + dy);
	}

	// Off-screen edge indicators pointing toward cairns outside the viewport
	let edgeIndicators = $derived.by<EdgeIndicator[]>(() => {
		if (!positionsReady) return [];

		const cx = VP_W / 2;
		const cy = VP_H / 2;
		const halfW = cx - EDGE_INSET;
		const halfH = cy - EDGE_INSET;

		const candidates = resolvedMarkers
			.map((m) => {
				const vx = m.x - camX;
				const vy = m.y - camY;
				const isOffScreen = vx < 14 || vx > VP_W - 14 || vy < 14 || vy > VP_H - 14;
				if (!isOffScreen) return null;
				const dx = vx - cx;
				const dy = vy - cy;
				const dist = Math.hypot(dx, dy);
				return { marker: m, dx, dy, dist };
			})
			.filter((c): c is NonNullable<typeof c> => c !== null)
			.sort((a, b) => {
				const pDiff = KIND_PRIORITY[a.marker.kind] - KIND_PRIORITY[b.marker.kind];
				if (pDiff !== 0) return pDiff;
				return a.dist - b.dist;
			});

		const list: EdgeIndicator[] = [];
		for (const item of candidates) {
			if (list.length >= MAX_EDGE_INDICATORS) break;
			const { marker, dx, dy } = item;
			const tx = dx !== 0 ? halfW / Math.abs(dx) : Infinity;
			const ty = dy !== 0 ? halfH / Math.abs(dy) : Infinity;
			const t = Math.min(tx, ty);
			const ix = cx + dx * t;
			const iy = cy + dy * t;

			const overlaps = list.some((p) => Math.hypot(p.x - ix, p.y - iy) < EDGE_MIN_SPACING);
			if (overlaps) continue;

			list.push({
				uri: marker.uri,
				title: marker.title,
				kind: marker.kind,
				x: ix,
				y: iy,
				angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
				worldX: marker.x,
				worldY: marker.y
			});
		}

		return list;
	});

	let visibleMarkers = $derived.by(() => {
		if (!positionsReady) return [];
		return resolvedMarkers
			.map((marker) => ({
				...marker,
				vx: marker.x - camX,
				vy: marker.y - camY
			}))
			.filter(
				(m) => m.vx >= -24 && m.vx <= VP_W + 24 && m.vy >= -24 && m.vy <= VP_H + 24
			);
	});

	let terrainMatchesSeed = $derived(rendered !== null && rendered.seed === activeSeed);
	let terrainOffsetX = $derived(terrainMatchesSeed && rendered ? rendered.wx0 - camX : 0);
	let terrainOffsetY = $derived(terrainMatchesSeed && rendered ? rendered.wy0 - camY : 0);

	let homeVpX = $derived(homeCenter.x - camX);
	let homeVpY = $derived(homeCenter.y - camY);
	let showHomeDot = $derived(
		positionsReady &&
			homeVpX >= -16 &&
			homeVpX <= VP_W + 16 &&
			homeVpY >= -16 &&
			homeVpY <= VP_H + 16
	);

	let isSeedDirty = $derived(
		draftSeed !== null && draftSeed.trim().length > 0 && draftSeed.trim() !== activeSeed
	);
	let isHomeSeed = $derived(activeSeed === homeSeed);

	function handleSeedSubmit(e: SubmitEvent) {
		e.preventDefault();
		const candidate = seedInputValue.trim();
		if (!candidate) {
			draftSeed = null;
			return;
		}
		applySeed(candidate);
	}
</script>

<div class="wrapper">
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<div
		bind:this={mapEl}
		class="mapContainer"
		class:dragging={isDragging}
		onpointerdown={handlePointerDown}
		onpointermove={handlePointerMove}
		onpointerup={finishDrag}
		onpointercancel={finishDrag}
		onclickcapture={handleClickCapture}
		onkeydown={handleMapKeyDown}
		tabindex="0"
		role="region"
		aria-label="Trail map for seed {activeSeed}. Drag or use arrow keys to pan."
	>
		<!-- Pannable terrain layer (raster + vectors move together with zero lag) -->
		<div
			class="terrainLayer"
			class:terrainDimmed={!terrainMatchesSeed && pending}
			style:transform="translate3d({(terrainOffsetX / VP_W) * 100}%, {(terrainOffsetY / VP_H) * 100}%, 0)"
		>
			<!-- Layer 1: Elevation fills × hillshade (raster) -->
			<canvas
				bind:this={canvasEl}
				class="terrainCanvas"
				width={VP_W}
				height={VP_H}
				aria-hidden="true"
			></canvas>

			<!-- Vector terrain layers -->
			{#if view}
				<svg class="terrainSvg" viewBox="0 0 {VP_W} {VP_H}" aria-hidden="true">
					<!-- Layer 2: Rivers -->
					<g>
						{#each view.rivers as river, i (i)}
							<path
								d={river.d}
								fill="none"
								stroke="#1F3D3A"
								stroke-width={river.width}
								stroke-linecap="round"
								stroke-linejoin="round"
							/>
						{/each}
					</g>

					<!-- Layer 4: Forest stipple -->
					<g>
						{#each view.forestDots as dot, i (i)}
							<circle
								cx={dot.x}
								cy={dot.y}
								r={1.1}
								fill="var(--color-accent-secondary)"
								opacity={0.28}
							/>
						{/each}
					</g>

					<!-- Layer 5: Organic trails -->
					<g>
						{#each view.trails as d, i (i)}
							<path
								{d}
								fill="none"
								stroke="var(--color-accent)"
								stroke-width={1}
								stroke-dasharray="4 4"
								stroke-linecap="round"
								opacity={0.45}
							/>
						{/each}
					</g>

					<!-- Layer 6: Contour lines (uniform sepia, weight-only hierarchy) -->
					<g>
						{#each view.contours as contour (contour.level)}
							<path
								d={contour.d}
								fill="none"
								stroke="#8A7560"
								stroke-width={contour.isMajor ? 1.4 : 0.7}
								opacity={contour.isMajor ? 0.75 : 0.5}
								stroke-linecap="round"
							/>
						{/each}
					</g>
				</svg>
			{/if}
		</div>

		<!-- On-screen cairn markers -->
		{#each visibleMarkers as marker (marker.uri)}
			<a
				href={marker.href}
				draggable={false}
				class="marker {marker.kind}"
				style:left="{(marker.vx / VP_W) * 100}%"
				style:top="{(marker.vy / VP_H) * 100}%"
				title={marker.title}
			>
				<span class="markerGlyph" aria-hidden="true">{MARKER_GLYPH[marker.kind]}</span>
				<span class="markerLabel">{marker.title}</span>
			</a>
		{/each}

		<!-- Trailhead / home position dot -->
		{#if showHomeDot}
			<div
				class="player"
				style:left="{(homeVpX / VP_W) * 100}%"
				style:top="{(homeVpY / VP_H) * 100}%"
				aria-label="Your starting position"
			></div>
		{/if}

		<!-- Clickable off-screen edge indicators -->
		{#each edgeIndicators as ind (ind.uri)}
			<button
				type="button"
				class="edgeIndicator edge_{ind.kind}"
				style:left="{(ind.x / VP_W) * 100}%"
				style:top="{(ind.y / VP_H) * 100}%"
				onclick={() => panToWorld(ind.worldX, ind.worldY)}
				title="Pan to {ind.title}"
				aria-label="Pan to {ind.title}"
			>
				<svg
					class="edgeArrow"
					style:transform="rotate({ind.angleDeg}deg)"
					width="12"
					height="12"
					viewBox="0 0 12 12"
					aria-hidden="true"
				>
					<path
						d="M3 2 L9 6 L3 10"
						fill="none"
						stroke="currentColor"
						stroke-width="1.6"
						stroke-linecap="round"
						stroke-linejoin="round"
					/>
				</svg>
			</button>
		{/each}

		<!-- Loading status pill while generating a new seed's world -->
		{#if placing || (!terrainMatchesSeed && pending)}
			<div class="statusPill" role="status" aria-live="polite">charting…</div>
		{/if}

		<!-- Recenter button -->
		<button
			type="button"
			class="recenterButton"
			class:recenterActive={isOffCenter}
			onclick={handleRecenter}
			aria-label="Recenter map"
			title="Recenter map"
		>
			<span aria-hidden="true">⌖</span>
			<span>Recenter</span>
		</button>
	</div>

	<!-- Charm HUD -->
	{#if currentCharm}
		<div class="charmHud">
			<span>{currentCharm.symbol}</span>
			<span class="charmText">{currentCharm.text}</span>
		</div>
	{/if}

	<!-- User-facing seed bar -->
	<form class="seedBar" onsubmit={handleSeedSubmit}>
		<label class="seedLabel" for="trail-seed-input">Seed</label>
		<input
			id="trail-seed-input"
			class="seedInput"
			type="text"
			value={seedInputValue}
			oninput={(e) => {
				draftSeed = (e.currentTarget as HTMLInputElement).value;
			}}
			onkeydown={(e) => {
				if (e.key === 'Escape') {
					draftSeed = null;
					(e.currentTarget as HTMLInputElement).blur();
				}
			}}
			placeholder="moss-hollow-ridge"
			spellcheck={false}
			autocomplete="off"
			aria-label="Map seed"
		/>
		{#if isSeedDirty}
			<button class="seedButton seedApply" type="submit">Apply</button>
		{/if}
		<button
			class="seedButton"
			type="button"
			onclick={() => applySeed(randomWordSeed())}
			title="Explore a random map seed"
		>
			⟳ Randomize
		</button>
		<button
			class="seedButton"
			type="button"
			onclick={() => applySeed(homeSeed)}
			disabled={isHomeSeed}
			title={isHomeSeed
				? 'Viewing your personal map seed'
				: `Return to your map (${homeSeed})`}
		>
			My map
		</button>
	</form>
</div>

<style>
	.wrapper {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-4);
		padding: var(--space-6) var(--space-4);
		flex: 1;
	}

	.mapContainer {
		position: relative;
		width: 640px;
		height: 640px;
		max-width: 100%;
		aspect-ratio: 1 / 1;
		overflow: hidden;
		background-color: var(--color-bg);
		border: 1px solid var(--color-bg-deep);
		cursor: grab;
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
	}

	.mapContainer.dragging {
		cursor: grabbing;
	}

	.terrainLayer {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
		will-change: transform;
		transition: opacity var(--transition-base);
	}

	.terrainDimmed {
		opacity: 0.65;
	}

	.terrainCanvas,
	.terrainSvg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}

	/* Cairn markers */
	.marker {
		position: absolute;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-1);
		text-decoration: none;
		transform: translate(-50%, -50%);
		transition: transform var(--transition-fast);
		z-index: 2;
	}

	.marker:hover,
	.marker:focus-visible {
		transform: translate(-50%, -50%) scale(1.22);
		z-index: 3;
	}

	.markerGlyph {
		font-size: 1rem;
		line-height: 1;
		text-shadow: 0 1px 4px var(--color-bg);
	}

	.markerLabel {
		font-family: var(--font-mono);
		font-size: 0.65rem;
		color: var(--color-text);
		white-space: nowrap;
		max-width: 8rem;
		overflow: hidden;
		text-overflow: ellipsis;
		text-align: center;
		opacity: 0;
		transition: opacity var(--transition-fast);
		padding: 2px var(--space-2);
		background: var(--color-bg);
		border: 1px solid var(--color-bg-deep);
		pointer-events: none;
	}

	.marker:hover .markerLabel,
	.marker:focus-visible .markerLabel {
		opacity: 1;
	}

	.mine .markerGlyph {
		color: var(--color-accent);
	}

	.visited .markerGlyph {
		color: var(--color-text-muted);
	}

	.discoverable .markerGlyph {
		color: var(--color-accent-secondary);
		opacity: 0.68;
	}

	.discoverable:hover .markerGlyph,
	.discoverable:focus-visible .markerGlyph {
		opacity: 1;
	}

	/* Home / trailhead dot */
	.player {
		position: absolute;
		width: 0.5rem;
		height: 0.5rem;
		border-radius: 50%;
		background-color: var(--color-accent);
		border: 1.5px solid var(--color-bg);
		box-shadow: 0 0 0 1.5px var(--color-accent);
		transform: translate(-50%, -50%);
		z-index: 1;
		pointer-events: none;
	}

	/* Off-screen edge indicators */
	.edgeIndicator {
		position: absolute;
		transform: translate(-50%, -50%);
		z-index: 5;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 22px;
		height: 22px;
		padding: 0;
		border-radius: 50%;
		border: 1px solid var(--color-bg-deep);
		background-color: color-mix(in srgb, var(--color-bg) 82%, transparent);
		cursor: pointer;
		opacity: 0.78;
		transition:
			opacity var(--transition-fast),
			border-color var(--transition-fast),
			transform var(--transition-fast);
	}

	.edgeIndicator:hover,
	.edgeIndicator:focus-visible {
		opacity: 1;
		border-color: var(--color-accent);
		transform: translate(-50%, -50%) scale(1.15);
		z-index: 6;
	}

	.edgeArrow {
		display: block;
	}

	.edge_mine {
		color: var(--color-accent);
	}

	.edge_visited {
		color: var(--color-text-muted);
	}

	.edge_discoverable {
		color: var(--color-accent-secondary);
		opacity: 0.55;
	}

	.edge_discoverable:hover,
	.edge_discoverable:focus-visible {
		opacity: 1;
	}

	/* Frame overlays */
	.statusPill {
		position: absolute;
		top: var(--space-3);
		left: var(--space-3);
		z-index: 6;
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text-muted);
		background-color: color-mix(in srgb, var(--color-bg) 85%, transparent);
		border: 1px solid var(--color-bg-deep);
		padding: var(--space-1) var(--space-2);
		pointer-events: none;
	}

	.recenterButton {
		position: absolute;
		right: var(--space-3);
		bottom: var(--space-3);
		z-index: 6;
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text-muted);
		background-color: color-mix(in srgb, var(--color-bg) 86%, transparent);
		border: 1px solid var(--color-bg-deep);
		padding: var(--space-1) var(--space-2);
		cursor: pointer;
		opacity: 0.7;
		transition:
			opacity var(--transition-fast),
			color var(--transition-fast),
			border-color var(--transition-fast);
	}

	.recenterActive {
		opacity: 0.95;
		color: var(--color-text);
	}

	.recenterButton:hover,
	.recenterButton:focus-visible {
		opacity: 1;
		color: var(--color-accent);
		border-color: var(--color-accent);
	}

	/* Charm HUD */
	.charmHud {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		font-size: var(--text-sm);
	}

	.charmText {
		font-family: var(--font-heading);
		font-style: italic;
		color: var(--color-text-muted);
		font-size: var(--text-xs);
	}

	/* Seed bar */
	.seedBar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		width: 100%;
		max-width: 640px;
	}

	.seedLabel {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text-subtle);
		text-transform: lowercase;
	}

	.seedInput {
		flex: 1 1 11rem;
		min-width: 9rem;
		max-width: 16rem;
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text);
		background-color: var(--color-bg-subtle);
		border: 1px solid var(--color-bg-deep);
		padding: var(--space-1) var(--space-2);
		transition: border-color var(--transition-fast);
	}

	.seedInput::placeholder {
		color: var(--color-text-subtle);
	}

	.seedInput:focus {
		outline: none;
		border-color: var(--color-accent);
	}

	.seedButton {
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		color: var(--color-text-muted);
		background: transparent;
		border: 1px solid var(--color-bg-deep);
		padding: var(--space-1) var(--space-3);
		cursor: pointer;
		white-space: nowrap;
		transition:
			color var(--transition-fast),
			border-color var(--transition-fast),
			opacity var(--transition-fast);
	}

	.seedButton:hover:not(:disabled),
	.seedButton:focus-visible:not(:disabled) {
		color: var(--color-accent);
		border-color: var(--color-accent);
	}

	.seedButton:disabled {
		opacity: 0.45;
		cursor: default;
	}

	.seedApply {
		color: var(--color-text);
		border-color: var(--color-accent);
	}
</style>
