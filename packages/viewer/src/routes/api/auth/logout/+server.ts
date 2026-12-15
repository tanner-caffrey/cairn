import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getOAuthClient } from '$lib/server/oauth';
import { clearSessionCookies, getSession } from '$lib/server/session';
import { isMockMode } from '$lib/server/mock-data';

export const POST: RequestHandler = async (event) => {
	const { cookies, url, locals } = event;
	const session = locals.session ?? (await getSession(event));

	if (session?.did && !isMockMode(locals.runtimeEnv)) {
		try {
			const client = getOAuthClient(url.origin, locals.runtimeEnv, locals.db);
			await client.revoke(session.did);
		} catch (error) {
			console.error('OAuth session revoke error:', error);
		}
	}

	clearSessionCookies(cookies);
	return json({ success: true });
};
