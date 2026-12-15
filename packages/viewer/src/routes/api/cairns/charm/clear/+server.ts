import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAuthenticatedAgent } from '$lib/server/session';

export const POST: RequestHandler = async (event) => {
	const auth = await getAuthenticatedAgent(event);
	if (!auth) {
		return json({ error: 'Not authenticated' }, { status: 401 });
	}

	try {
		let scope: 'public' | 'private' | 'both' = 'public';
		try {
			const body = (await event.request.json()) as { scope?: unknown };
			if (body?.scope === 'private' || body?.scope === 'both' || body?.scope === 'public') {
				scope = body.scope;
			}
		} catch {
			// Empty request body defaults to 'public'
		}

		if (scope === 'public' || scope === 'both') {
			await auth.cairnAgent.setDownCharm();
		}

		if ((scope === 'private' || scope === 'both') && auth.spacesSupported) {
			await auth.cairnAgent.setDownPrivateCharm();
		}

		return json({ success: true, scope });
	} catch (error) {
		console.error('Clear charm error:', error);
		return json({ error: 'Failed to set down charm' }, { status: 500 });
	}
};
