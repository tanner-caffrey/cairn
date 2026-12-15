import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAuthenticatedAgent } from '$lib/server/session';

export const GET: RequestHandler = async (event) => {
	const auth = await getAuthenticatedAgent(event);
	if (!auth) {
		return json({ error: 'Not authenticated' }, { status: 401 });
	}

	try {
		const archive = await auth.cairnAgent.exportUserData();
		const date = new Date().toISOString().slice(0, 10);

		return new Response(JSON.stringify(archive, null, 2), {
			status: 200,
			headers: {
				'Content-Type': 'application/json; charset=utf-8',
				'Content-Disposition': `attachment; filename="cairn-records-${date}.json"`,
				'Cache-Control': 'no-store'
			}
		});
	} catch (error) {
		console.error('Export user data error:', error);
		return json({ error: 'Failed to export records' }, { status: 500 });
	}
};
