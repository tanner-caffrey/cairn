import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { CairnAgent, parseAtUri, type CairnRecord } from '@cairn-garden/sdk';
import { getAuthenticatedAgent } from '$lib/server/session';
import { getAgentForHandle } from '$lib/server/pds';
import { indexVisit } from '$lib/server/discovery';

interface VisitBody {
	cairnUri?: unknown;
	acceptCharm?: boolean;
	isPrivate?: boolean;
	reflection?: unknown;
	privateCharm?: boolean;
}

export const POST: RequestHandler = async (event) => {
	const { request, locals } = event;
	const auth = await getAuthenticatedAgent(event);

	if (!auth) {
		return json({ error: 'Not authenticated' }, { status: 401 });
	}

	try {
		const body = (await request.json()) as VisitBody;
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

		const usePrivateVisit = Boolean(body.isPrivate && auth.spacesSupported);
		const reflection =
			typeof body.reflection === 'string' && body.reflection.trim()
				? body.reflection.trim().slice(0, 2000)
				: undefined;

		const visit = usePrivateVisit
			? await auth.cairnAgent.recordPrivateVisit(cairnUri, { reflection })
			: await auth.cairnAgent.visit(cairnUri);

		// Never index private Space visits in public discovery
		if (!usePrivateVisit) {
			await indexVisit(cairnUri, visit.uri, locals.db).catch((err) => {
				console.error('Failed to index visit:', err);
			});
		}

		// Check if the cairn grants a charm on visit
		let charmGranted: { text?: string; symbol?: string; isPrivate?: boolean } | undefined;
		if (body.acceptCharm !== false) {
			try {
				let cairn: CairnRecord | null = null;
				if (auth.isMock) {
					cairn = await auth.cairnAgent.getCairnByUri(cairnUri);
				} else if (cairnUri.startsWith('at:space/')) {
					const spaceUri = cairnUri.split('/').slice(0, 4).join('/');
					cairn = await auth.cairnAgent.getCircleCairn(spaceUri);
				} else {
					const creatorAgent = await getAgentForHandle(creatorDid, locals.runtimeEnv);
					if (creatorAgent) {
						const creatorCairnAgent = new CairnAgent({ agent: creatorAgent });
						cairn = await creatorCairnAgent.getCairnByUri(cairnUri);
					}
				}

				const charmConfig = cairn?.value.charmConfig;
				if (
					charmConfig?.enabled &&
					(charmConfig.trigger === 'on-visit' || charmConfig.trigger === 'on-either')
				) {
					const usePrivateCharm = Boolean(body.privateCharm && auth.spacesSupported);
					if (usePrivateCharm) {
						await auth.cairnAgent.acceptPrivateCharm(cairnUri, visit.uri, {
							text: charmConfig.text,
							symbol: charmConfig.symbol
						});
					} else {
						await auth.cairnAgent.acceptCharm(cairnUri, visit.uri, {
							text: charmConfig.text,
							symbol: charmConfig.symbol
						});
					}
					charmGranted = {
						text: charmConfig.text,
						symbol: charmConfig.symbol,
						isPrivate: usePrivateCharm
					};
				}
			} catch (e) {
				console.error('Failed to check charm on visit:', e);
			}
		}

		return json({
			success: true,
			visit: {
				uri: visit.uri,
				cid: visit.cid,
				...visit.value
			},
			isPrivate: usePrivateVisit,
			...(charmGranted ? { charmGranted } : {})
		});
	} catch (error) {
		console.error('Visit error:', error);
		return json({ error: 'Failed to record visit' }, { status: 500 });
	}
};
