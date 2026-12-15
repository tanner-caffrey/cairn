import type { RequestHandler } from './$types';
import { renderOgCardPng } from '$lib/server/og';

const CACHE_CONTROL = 'public, max-age=3600, s-maxage=86400';

export const GET: RequestHandler = async ({ url, platform }) => {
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
			console.error('Edge cache match failed for OG card:', error);
		}
	}

	try {
		const sp = url.searchParams;
		const png = await renderOgCardPng({
			title: sp.get('title'),
			creator: sp.get('creator'),
			description: sp.get('description'),
			preset: sp.get('preset'),
			theme: sp.get('theme'),
			bg: sp.get('bg'),
			text: sp.get('text'),
			accent: sp.get('accent'),
			font: sp.get('font')
		});

		const response = new Response(png as unknown as BodyInit, {
			status: 200,
			headers: {
				'Content-Type': 'image/png',
				'Cache-Control': CACHE_CONTROL,
				'X-Cache': 'MISS'
			}
		});

		if (edgeCache) {
			const putPromise = edgeCache
				.put(
					cacheKey as unknown as Parameters<typeof edgeCache.put>[0],
					response.clone() as unknown as Parameters<typeof edgeCache.put>[1]
				)
				.catch((err) => {
					console.error('Edge cache put failed for OG card:', err);
				});
			if (platform?.ctx?.waitUntil) {
				platform.ctx.waitUntil(putPromise);
			} else {
				await putPromise;
			}
		}

		return response;
	} catch (error) {
		console.error('OG card render failed:', error);
		return new Response('Failed to render OG image', { status: 500 });
	}
};
