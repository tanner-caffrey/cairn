import type { RequestHandler } from './$types';
import { fetchImageBlob } from '$lib/server/blob';

const CACHE_CONTROL = 'public, max-age=31536000, immutable';

export const GET: RequestHandler = async ({ params, url, platform, locals }) => {
	const did = decodeURIComponent(params.did || '').trim();
	const cid = decodeURIComponent(params.cid || '').trim();

	if (!did || !cid) {
		return new Response('Missing DID or CID', { status: 400 });
	}

	const edgeCache = platform?.caches?.default;
	const cacheKey = new Request(url.href, { method: 'GET' });

	if (edgeCache) {
		try {
			const cached = await edgeCache.match(
				cacheKey as unknown as Parameters<typeof edgeCache.match>[0]
			);
			if (cached) {
				const headers = new Headers(cached.headers as unknown as HeadersInit);
				headers.set('X-Cache', 'HIT');
				return new Response(cached.body as unknown as BodyInit, {
					status: cached.status,
					headers
				});
			}
		} catch (error) {
			console.error('Edge cache match failed for blob:', error);
		}
	}

	const blob = await fetchImageBlob(did, cid, locals.runtimeEnv);
	if (!blob) {
		return new Response('Blob not found', { status: 404 });
	}

	const headers = new Headers({
		'Content-Type': blob.type,
		'Cache-Control': CACHE_CONTROL,
		'X-Content-Type-Options': 'nosniff',
		'X-Cache': 'MISS'
	});

	const response = new Response(blob.bytes as unknown as BodyInit, {
		status: 200,
		headers
	});

	if (edgeCache) {
		const putPromise = edgeCache
			.put(
				cacheKey as unknown as Parameters<typeof edgeCache.put>[0],
				response.clone() as unknown as Parameters<typeof edgeCache.put>[1]
			)
			.catch((err) => {
				console.error('Edge cache put failed for blob:', err);
			});
		if (platform?.ctx?.waitUntil) {
			platform.ctx.waitUntil(putPromise);
		} else {
			await putPromise;
		}
	}

	return response;
};
