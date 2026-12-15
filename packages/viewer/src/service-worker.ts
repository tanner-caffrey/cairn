/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />

import { build, files, version } from '$service-worker';

const sw = self as unknown as ServiceWorkerGlobalScope;

const ASSET_CACHE = `cairn-assets-${version}`;
const BLOB_CACHE = 'cairn-image-blobs-v1';
const PAGE_CACHE = 'cairn-pages-v1';

const PRECACHE_ASSETS = [...build, ...files];

sw.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(ASSET_CACHE)
			.then((cache) => cache.addAll(PRECACHE_ASSETS))
			.then(() => sw.skipWaiting())
	);
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(
					keys
						.filter((key) => key.startsWith('cairn-assets-') && key !== ASSET_CACHE)
						.map((key) => caches.delete(key))
				)
			)
			.then(() => sw.clients.claim())
	);
});

sw.addEventListener('fetch', (event) => {
	const { request } = event;
	if (request.method !== 'GET') return;

	const url = new URL(request.url);
	if (url.origin !== sw.location.origin) return;

	// Precached static & build assets: cache-first
	if (PRECACHE_ASSETS.includes(url.pathname)) {
		event.respondWith(
			caches.match(request).then((cached) => cached ?? fetch(request))
		);
		return;
	}

	// Proxied ATProto image blobs: cache-first
	if (url.pathname.startsWith('/api/blob/')) {
		event.respondWith(
			caches.open(BLOB_CACHE).then(async (cache) => {
				const cached = await cache.match(request);
				if (cached) return cached;
				const response = await fetch(request);
				if (response.ok) {
					cache.put(request, response.clone()).catch(() => {});
				}
				return response;
			})
		);
		return;
	}

	// Never cache auth or mutable API routes
	if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/oauth-')) {
		return;
	}

	// HTML navigation requests: network-first with /offline fallback
	if (request.mode === 'navigate') {
		event.respondWith(
			fetch(request)
				.then((response) => {
					if (response.ok && url.pathname.startsWith('/c/')) {
						const copy = response.clone();
						caches.open(PAGE_CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
					}
					return response;
				})
				.catch(async () => {
					const cached = await caches.match(request);
					if (cached) return cached;
					const offline = await caches.match('/offline');
					return (
						offline ??
						new Response('Offline — reconnect to visit cairns.', {
							status: 503,
							headers: { 'Content-Type': 'text/plain; charset=utf-8' }
						})
					);
				})
		);
	}
});
