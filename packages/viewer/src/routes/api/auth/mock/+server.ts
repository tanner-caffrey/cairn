import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { isMockMode } from '$lib/server/mock-data';
import { setMockCookie } from '$lib/server/session';

export const POST: RequestHandler = async ({ cookies, url, locals }) => {
	if (!isMockMode(locals.runtimeEnv)) {
		return json({ error: 'Mock mode is disabled' }, { status: 403 });
	}

	setMockCookie(cookies, url.origin, locals.runtimeEnv);
	return json({ success: true });
};
