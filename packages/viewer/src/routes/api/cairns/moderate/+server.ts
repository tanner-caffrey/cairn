import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { parseAtUri, type TokenDisplayStatus } from '@cairn-garden/sdk';
import { getAuthenticatedAgent } from '$lib/server/session';

export const POST: RequestHandler = async (event) => {
	const auth = await getAuthenticatedAgent(event);
	if (!auth) {
		return json({ error: 'Not authenticated' }, { status: 401 });
	}

	try {
		const body = (await event.request.json()) as {
			cairnUri?: unknown;
			tokenUri?: unknown;
			status?: unknown;
		};

		const cairnUri = typeof body.cairnUri === 'string' ? body.cairnUri.trim() : '';
		const tokenUri = typeof body.tokenUri === 'string' ? body.tokenUri.trim() : '';
		const status = body.status;

		if (!cairnUri || !tokenUri || (status !== 'shown' && status !== 'hidden')) {
			return json(
				{ error: "cairnUri, tokenUri, and status ('shown' | 'hidden') are required" },
				{ status: 400 }
			);
		}

		let creatorDid: string;
		try {
			creatorDid = parseAtUri(cairnUri).repo;
			parseAtUri(tokenUri);
		} catch {
			return json({ error: 'Invalid cairnUri or tokenUri' }, { status: 400 });
		}

		if (creatorDid !== auth.did) {
			return json(
				{ error: 'You can only moderate tokens on your own cairns' },
				{ status: 403 }
			);
		}

		const nextStatus: TokenDisplayStatus = status;
		let storedInSpace = false;
		let uri: string;

		if (nextStatus === 'hidden' && auth.spacesSupported) {
			try {
				const privateRecord = await auth.cairnAgent.setPrivateTokenDisplay(
					cairnUri,
					tokenUri,
					'hidden'
				);
				uri = privateRecord.uri;
				storedInSpace = true;

				// If the token was previously marked publicly 'shown', update the public
				// record too so non-creator visitors stop seeing it.
				try {
					const publicDisplays = await auth.cairnAgent.listTokenDisplays(auth.did, cairnUri);
					const wasPubliclyShown = publicDisplays.some(
						(d) => d.value.token === tokenUri && d.value.status === 'shown'
					);
					if (wasPubliclyShown) {
						await auth.cairnAgent.setTokenDisplay(cairnUri, tokenUri, 'hidden');
					}
				} catch (syncErr) {
					console.error('Failed to sync previously-shown public display record:', syncErr);
				}
			} catch (spaceError) {
				console.error('Private moderation Space write failed, falling back to public repo:', spaceError);
				const fallback = await auth.cairnAgent.setTokenDisplay(
					cairnUri,
					tokenUri,
					nextStatus
				);
				uri = fallback.uri;
				storedInSpace = false;
			}
		} else {
			const record = await auth.cairnAgent.setTokenDisplay(cairnUri, tokenUri, nextStatus);
			uri = record.uri;
		}

		return json({
			success: true,
			status: nextStatus,
			uri,
			storedInSpace
		});
	} catch (error) {
		console.error('Moderate token error:', error);
		return json({ error: 'Failed to update token display status' }, { status: 500 });
	}
};
