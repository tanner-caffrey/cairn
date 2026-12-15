import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getOAuthClient } from '$lib/server/oauth';

export const GET: RequestHandler = async ({ url, locals }) => {
	const client = getOAuthClient(url.origin, locals.runtimeEnv, locals.db);
	const jwks = await client.getJwks();
	return json(jwks, {
		headers: {
			'Cache-Control': 'public, max-age=3600'
		}
	});
};
