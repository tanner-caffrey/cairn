import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getOAuthClientMetadata } from '$lib/server/oauth';

export const GET: RequestHandler = async ({ url, locals }) => {
	const metadata = getOAuthClientMetadata(url.origin, locals.runtimeEnv);
	return json(metadata, {
		headers: {
			'Cache-Control': 'public, max-age=300'
		}
	});
};
