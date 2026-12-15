import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { parseAtUri } from '@cairn-garden/sdk';
import { getAuthenticatedAgent } from '$lib/server/session';
import { removeIndexedCairn } from '$lib/server/discovery';
import { deleteShortCodeForCairn } from '$lib/server/short-codes';

export const POST: RequestHandler = async (event) => {
	const { request, locals } = event;
	const auth = await getAuthenticatedAgent(event);

	if (!auth) {
		return json({ error: 'Not authenticated' }, { status: 401 });
	}

	try {
		const body = (await request.json()) as { cairnUri?: unknown };
		const cairnUri = typeof body.cairnUri === 'string' ? body.cairnUri.trim() : '';

		if (!cairnUri) {
			return json({ error: 'Cairn URI is required' }, { status: 400 });
		}

		let creatorDid: string;
		try {
			creatorDid = parseAtUri(cairnUri).repo;
		} catch {
			return json({ error: 'Invalid cairn URI' }, { status: 400 });
		}

		if (creatorDid !== auth.did) {
			return json({ error: 'You can only delete your own cairns' }, { status: 403 });
		}

		await auth.cairnAgent.deleteCairn(cairnUri);

		await Promise.allSettled([
			removeIndexedCairn(cairnUri, locals.db),
			deleteShortCodeForCairn(cairnUri, locals.db)
		]);

		return json({ success: true });
	} catch (error) {
		console.error('Delete cairn error:', error);
		return json({ error: 'Failed to delete cairn' }, { status: 500 });
	}
};
