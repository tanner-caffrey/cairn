import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import type {
	BlobRef,
	CairnVisibility,
	CharmConfig,
	CreateCairnInput,
	ModerationConfig,
	ThemeConfig,
	TokenConfig
} from '@cairn-garden/sdk';
import { getAuthenticatedAgent } from '$lib/server/session';
import { canRaiseCairn } from '$lib/server/allowlist';
import { resolveDidToHandle, resolveHandleToDid } from '$lib/server/pds';
import { getOrCreateShortCodeForCairn } from '$lib/server/short-codes';
import { indexCairn } from '$lib/server/discovery';

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

interface CreateBody {
	name?: unknown;
	title?: unknown;
	description?: unknown;
	imagery?: BlobRef;
	imageAlt?: unknown;
	tags?: unknown;
	visibility?: unknown;
	allowPrivateTokens?: unknown;
	memberDids?: unknown;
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

	const allowed = await canRaiseCairn(auth.did, locals.runtimeEnv);
	if (!allowed) {
		return json(
			{
				error:
					'Raising new cairns is currently limited to early stewards. Any ATProto account can visit cairns, leave tokens, and carry charms.'
			},
			{ status: 403 }
		);
	}

	try {
		const body = (await request.json()) as CreateBody;
		const trimmedName = typeof body.name === 'string' ? body.name.trim().toLowerCase() : '';
		const trimmedTitle = typeof body.title === 'string' ? body.title.trim() : '';

		if (!trimmedName || !trimmedTitle) {
			return json({ error: 'Name and title are required' }, { status: 400 });
		}

		if (trimmedName.length > 128 || !SLUG_PATTERN.test(trimmedName)) {
			return json(
				{
					error:
						'Slug must use lowercase letters, numbers, and hyphens (max 128 characters)'
				},
				{ status: 400 }
			);
		}

		const visibility: CairnVisibility =
			body.visibility === 'unlisted' || body.visibility === 'private'
				? body.visibility
				: 'public';
		const allowPrivateTokens = body.allowPrivateTokens === true;

		const tags = Array.isArray(body.tags)
			? body.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
			: undefined;

		const cairnInput: CreateCairnInput = {
			name: trimmedName,
			title: trimmedTitle,
			description: typeof body.description === 'string' ? body.description : undefined,
			imagery: body.imagery,
			imageAlt: typeof body.imageAlt === 'string' ? body.imageAlt : undefined,
			tags,
			visibility,
			allowPrivateTokens,
			moderation: body.moderation,
			tokenConfig: body.tokenConfig,
			charmConfig: body.charmConfig,
			theme: body.theme
		};

		const creatorHandle =
			auth.handle || (await resolveDidToHandle(auth.did, locals.runtimeEnv)) || auth.did;

		// Invite-only / Circle Cairn backed by ATProto Spaces
		if (visibility === 'private') {
			if (!auth.spacesSupported) {
				return json(
					{
						error:
							"Private Circle Cairns require a PDS that supports ATProto Spaces. Choose 'unlisted' or 'public' visibility instead."
					},
					{ status: 400 }
				);
			}

			const rawMembers = Array.isArray(body.memberDids)
				? body.memberDids.filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
				: [];

			const resolvedMembers = await Promise.all(
				rawMembers.map((member) => resolveHandleToDid(member.trim(), locals.runtimeEnv))
			);
			const memberDids = Array.from(
				new Set(resolvedMembers.filter((d): d is string => Boolean(d) && d !== auth.did))
			);

			const circle = await auth.cairnAgent.createCircleCairn(cairnInput, memberDids);

			const shortCode = await getOrCreateShortCodeForCairn(
				{
					cairnUri: circle.cairn.uri,
					creatorDid: auth.did,
					creatorHandle,
					cairnName: trimmedName
				},
				locals.db
			).catch(() => null);

			return json({
				success: true,
				cairn: {
					uri: circle.cairn.uri,
					cid: circle.cairn.cid,
					...circle.cairn.value
				},
				spaceUri: circle.spaceUri,
				members: circle.members,
				shortCode
			});
		}

		// Public or unlisted cairn in user's ATProto repository
		let cairn = await auth.cairnAgent.createCairn(cairnInput);

		// If allowPrivateTokens enabled and Spaces supported, provision a raiser-only Space
		if (allowPrivateTokens && auth.spacesSupported) {
			try {
				const privateTokensSpaceUri = await auth.cairnAgent.createPrivateTokenSpace(cairn.uri);
				cairn = await auth.cairnAgent.updateCairn(cairn.uri, { privateTokensSpaceUri });
			} catch (spaceError) {
				console.error('Failed to provision private tokens Space during create:', spaceError);
			}
		}

		const [, shortCodeResult] = await Promise.allSettled([
			indexCairn(cairn, creatorHandle, locals.db),
			getOrCreateShortCodeForCairn(
				{
					cairnUri: cairn.uri,
					creatorDid: auth.did,
					creatorHandle,
					cairnName: trimmedName
				},
				locals.db
			)
		]);

		const shortCode =
			shortCodeResult.status === 'fulfilled' ? shortCodeResult.value : null;

		return json({
			success: true,
			cairn: {
				uri: cairn.uri,
				cid: cairn.cid,
				...cairn.value
			},
			shortCode
		});
	} catch (error) {
		console.error('Create cairn error:', error);
		const message = error instanceof Error ? error.message : 'Failed to raise cairn';
		const status = message.toLowerCase().includes('already exists') ? 409 : 500;
		return json({ error: message }, { status });
	}
};
