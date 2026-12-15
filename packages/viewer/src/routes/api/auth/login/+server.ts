import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getOAuthClient } from '$lib/server/oauth';

export const POST: RequestHandler = async ({ request, url, locals }) => {
	try {
		const body = (await request.json()) as { handle?: unknown; returnTo?: unknown };
		const rawHandle = typeof body.handle === 'string' ? body.handle.trim().replace(/^@/, '') : '';

		if (!rawHandle) {
			return json({ error: 'Handle is required' }, { status: 400 });
		}

		// Optional safe relative returnTo path encoded in OAuth state
		const returnTo =
			typeof body.returnTo === 'string' &&
			body.returnTo.startsWith('/') &&
			!body.returnTo.startsWith('//')
				? body.returnTo
				: undefined;

		const state = returnTo ? JSON.stringify({ returnTo }) : undefined;
		const client = getOAuthClient(url.origin, locals.runtimeEnv, locals.db);
		const authUrl = await client.authorize(rawHandle, state ? { state } : undefined);

		return json({ authUrl });
	} catch (error) {
		const cause =
			error instanceof Error && 'cause' in error
				? (error as Error & { cause?: unknown }).cause
				: undefined;
		console.error('OAuth login error:', {
			message: error instanceof Error ? error.message : String(error),
			cause: cause instanceof Error ? { message: cause.message, name: cause.name } : cause
		});
		return json({ error: 'Failed to start authorization' }, { status: 500 });
	}
};
