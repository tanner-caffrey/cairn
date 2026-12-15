import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	parseAtUri,
	type BlobRef,
	type CairnVisibility,
	type CharmConfig,
	type ModerationConfig,
	type ThemeConfig,
	type TokenConfig
} from '@cairn-garden/sdk';
import { getAuthenticatedAgent } from '$lib/server/session';
import { resolveDidToHandle } from '$lib/server/pds';
import { indexCairn, removeIndexedCairn } from '$lib/server/discovery';

interface UpdateBody {
	cairnUri?: unknown;
	title?: unknown;
	description?: unknown;
	imagery?: BlobRef | null;
	imageAlt?: string | null;
	tags?: string[];
	visibility?: CairnVisibility;
	allowPrivateTokens?: boolean;
	moderation?: ModerationConfig;
	tokenConfig?: TokenConfig;
	charmConfig?: CharmConfig;
	theme?: ThemeConfig;
}

export const POST: RequestHandler = async (event) => {
	const { request, locals } = event;
	const auth = await getAuthenticatedAgent(event);

	if (!auth) {
		return json({ error: 'Not authenticated' }, { status: 401 });
	}

	try {
		const body = (await request.json()) as UpdateBody;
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
			return json({ error: 'You can only update your own cairns' }, { status: 403 });
		}

		let privateTokensSpaceUri: string | undefined;
		if (body.allowPrivateTokens === true && auth.spacesSupported) {
			try {
				const existing = await auth.cairnAgent.getCairnByUri(cairnUri);
				if (existing && !existing.value.privateTokensSpaceUri) {
					privateTokensSpaceUri = await auth.cairnAgent.createPrivateTokenSpace(cairnUri);
				}
			} catch (spaceError) {
				console.error('Failed to provision private tokens Space during update:', spaceError);
			}
		}

		const updatedCairn = await auth.cairnAgent.updateCairn(cairnUri, {
			title: typeof body.title === 'string' ? body.title : undefined,
			description: typeof body.description === 'string' ? body.description : undefined,
			imagery: body.imagery,
			imageAlt: body.imageAlt,
			tags: body.tags,
			visibility: body.visibility,
			allowPrivateTokens: body.allowPrivateTokens,
			...(privateTokensSpaceUri ? { privateTokensSpaceUri } : {}),
			moderation: body.moderation,
			tokenConfig: body.tokenConfig,
			charmConfig: body.charmConfig,
			theme: body.theme
		});

		const creatorHandle =
			auth.handle || (await resolveDidToHandle(auth.did, locals.runtimeEnv)) || auth.did;

		if (updatedCairn.value.visibility === 'private') {
			await removeIndexedCairn(updatedCairn.uri, locals.db).catch((err) => {
				console.error('Failed to remove private cairn from discovery index:', err);
			});
		} else {
			await indexCairn(updatedCairn, creatorHandle, locals.db).catch((err) => {
				console.error('Failed to refresh cairn index after update:', err);
			});
		}

		return json({
			success: true,
			cairn: {
				uri: updatedCairn.uri,
				cid: updatedCairn.cid,
				...updatedCairn.value
			}
		});
	} catch (error) {
		console.error('Update cairn error:', error);
		return json({ error: 'Failed to update cairn' }, { status: 500 });
	}
};
