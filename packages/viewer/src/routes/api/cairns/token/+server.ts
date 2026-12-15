import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	CairnAgent,
	getCidFromBlobRef,
	parseAtUri,
	type CairnRecord,
	type TokenConfig,
	type VisitRecord
} from '@cairn-garden/sdk';
import { getAuthenticatedAgent } from '$lib/server/session';
import { getAgentForHandle } from '$lib/server/pds';
import { indexToken, indexVisit } from '$lib/server/discovery';

const MAX_TEXT_LENGTH = 1000;

interface TokenBody {
	cairnUri?: unknown;
	visitUri?: unknown;
	content?: unknown;
	acceptCharm?: boolean;
	isPrivateForRaiser?: boolean;
	isPrivateVisit?: boolean;
	privateCharm?: boolean;
}

function validateAndNormalizeContent(
	rawContent: unknown,
	tokenConfig?: TokenConfig
): { content?: Record<string, unknown>; error?: string } {
	const defaultSymbol = tokenConfig?.defaultSymbol || 'stone';
	const visitorChoosesSymbol = tokenConfig?.visitorChoosesSymbol !== false;
	const allowText = tokenConfig?.allowText !== false;
	const allowImage = tokenConfig?.allowImage === true;
	const allowLink = tokenConfig?.allowLink === true;

	if (rawContent === undefined || rawContent === null) {
		return { content: { $type: 'symbol', symbol: defaultSymbol } };
	}

	if (typeof rawContent !== 'object' || Array.isArray(rawContent)) {
		return { error: 'Token content must be an object' };
	}

	const input = rawContent as Record<string, unknown>;
	const type = typeof input.$type === 'string' ? input.$type : 'symbol';

	const resolveSymbol = (val: unknown): string | undefined => {
		if (typeof val !== 'string' || !val.trim()) return undefined;
		return visitorChoosesSymbol ? val.trim() : defaultSymbol;
	};

	if (type === 'symbol') {
		const symbol = resolveSymbol(input.symbol) ?? defaultSymbol;
		return { content: { $type: 'symbol', symbol } };
	}

	if (type === 'text') {
		if (!allowText) {
			return { error: 'Text tokens are not enabled on this cairn' };
		}
		const text = typeof input.text === 'string' ? input.text.trim() : '';
		if (!text) {
			return { error: 'Text token cannot be empty' };
		}
		if (text.length > MAX_TEXT_LENGTH) {
			return { error: `Text token exceeds ${MAX_TEXT_LENGTH} character limit` };
		}
		const symbol = resolveSymbol(input.symbol);
		return {
			content: {
				$type: 'text',
				text,
				...(symbol ? { symbol } : {})
			}
		};
	}

	if (type === 'image') {
		if (!allowImage) {
			return { error: 'Image tokens are not enabled on this cairn' };
		}
		const imageBlob = input.image ?? input.blob;
		if (!imageBlob || !getCidFromBlobRef(imageBlob)) {
			return { error: 'A valid uploaded image blob is required' };
		}
		const alt =
			typeof input.alt === 'string' && input.alt.trim()
				? input.alt.trim().slice(0, 500)
				: undefined;
		const text =
			typeof input.text === 'string' && input.text.trim()
				? input.text.trim().slice(0, MAX_TEXT_LENGTH)
				: undefined;
		const symbol = resolveSymbol(input.symbol);
		return {
			content: {
				$type: 'image',
				image: imageBlob,
				...(alt ? { alt } : {}),
				...(text ? { text } : {}),
				...(symbol ? { symbol } : {})
			}
		};
	}

	if (type === 'link') {
		if (!allowLink) {
			return { error: 'Link tokens are not enabled on this cairn' };
		}
		const rawUrl =
			typeof input.url === 'string'
				? input.url.trim()
				: typeof input.uri === 'string'
					? input.uri.trim()
					: '';
		if (!rawUrl) {
			return { error: 'Link URL is required' };
		}
		let parsedUrl: URL;
		try {
			parsedUrl = new URL(rawUrl);
		} catch {
			return { error: 'Link tokens must use a valid https:// URL' };
		}
		if (parsedUrl.protocol !== 'https:') {
			return { error: 'Link tokens must use a valid https:// URL' };
		}
		const title =
			typeof input.title === 'string' && input.title.trim()
				? input.title.trim().slice(0, 200)
				: undefined;
		const text =
			typeof input.text === 'string' && input.text.trim()
				? input.text.trim().slice(0, MAX_TEXT_LENGTH)
				: undefined;
		const symbol = resolveSymbol(input.symbol);
		return {
			content: {
				$type: 'link',
				url: parsedUrl.toString(),
				...(title ? { title } : {}),
				...(text ? { text } : {}),
				...(symbol ? { symbol } : {})
			}
		};
	}

	return { error: `Unsupported token content type: ${type}` };
}

export const POST: RequestHandler = async (event) => {
	const { request, locals } = event;
	const auth = await getAuthenticatedAgent(event);

	if (!auth) {
		return json({ error: 'Not authenticated' }, { status: 401 });
	}

	try {
		const body = (await request.json()) as TokenBody;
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

		// Load cairn definition for tokenConfig, privateTokensSpaceUri, and charmConfig
		let cairn: CairnRecord | null = null;
		try {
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
		} catch (e) {
			console.error('Failed to fetch cairn definition for token:', e);
		}

		const validation = validateAndNormalizeContent(body.content, cairn?.value.tokenConfig);
		if (validation.error || !validation.content) {
			return json({ error: validation.error || 'Invalid token content' }, { status: 400 });
		}

		const isPrivateForRaiser = body.isPrivateForRaiser === true;
		if (isPrivateForRaiser) {
			if (!auth.spacesSupported) {
				return json(
					{ error: 'Private notes for the raiser require ATProto Spaces support on your PDS' },
					{ status: 400 }
				);
			}
			if (!cairn?.value.allowPrivateTokens || !cairn.value.privateTokensSpaceUri) {
				return json(
					{ error: 'This cairn does not accept private notes for the raiser' },
					{ status: 400 }
				);
			}
		}

		// Auto-create a visit record first if visitUri was omitted
		let createdVisit: VisitRecord | null = null;
		let resolvedVisitUri =
			typeof body.visitUri === 'string' && body.visitUri.trim() ? body.visitUri.trim() : '';

		if (!resolvedVisitUri) {
			const usePrivateVisit = Boolean(
				(body.isPrivateVisit || isPrivateForRaiser) && auth.spacesSupported
			);
			createdVisit = usePrivateVisit
				? await auth.cairnAgent.recordPrivateVisit(cairnUri)
				: await auth.cairnAgent.visit(cairnUri);
			resolvedVisitUri = createdVisit.uri;

			if (!usePrivateVisit) {
				await indexVisit(cairnUri, resolvedVisitUri, locals.db).catch((err) => {
					console.error('Failed to index auto-created visit:', err);
				});
			}
		}

		let tokenResponse: Record<string, unknown>;
		let tokenUri: string;

		if (isPrivateForRaiser && cairn?.value.privateTokensSpaceUri) {
			const privateToken = await auth.cairnAgent.leavePrivateToken(
				cairn.value.privateTokensSpaceUri,
				cairnUri,
				validation.content,
				resolvedVisitUri
			);
			tokenUri = privateToken.uri;
			tokenResponse = {
				uri: privateToken.uri,
				cid: privateToken.cid,
				rkey: privateToken.rkey,
				authorDid: privateToken.authorDid,
				spaceUri: privateToken.spaceUri,
				...privateToken.value
			};
		} else {
			const token = await auth.cairnAgent.leaveToken(cairnUri, resolvedVisitUri, {
				content: validation.content
			});
			tokenUri = token.uri;
			await indexToken(cairnUri, token.uri, locals.db).catch((err) => {
				console.error('Failed to index token:', err);
			});
			tokenResponse = {
				uri: token.uri,
				cid: token.cid,
				...token.value
			};
		}

		// Grant charm if enabled and trigger matches
		let charmGranted: { text?: string; symbol?: string; isPrivate?: boolean } | undefined;
		if (body.acceptCharm !== false && cairn?.value.charmConfig?.enabled) {
			const trigger = cairn.value.charmConfig.trigger;
			const triggerMatches =
				trigger === 'on-token' ||
				trigger === 'on-either' ||
				(Boolean(createdVisit) && trigger === 'on-visit');

			if (triggerMatches) {
				try {
					const usePrivateCharm = Boolean(body.privateCharm && auth.spacesSupported);
					if (usePrivateCharm) {
						await auth.cairnAgent.acceptPrivateCharm(
							cairnUri,
							resolvedVisitUri,
							{
								text: cairn.value.charmConfig.text,
								symbol: cairn.value.charmConfig.symbol
							},
							tokenUri
						);
					} else {
						await auth.cairnAgent.acceptCharm(
							cairnUri,
							resolvedVisitUri,
							{
								text: cairn.value.charmConfig.text,
								symbol: cairn.value.charmConfig.symbol
							},
							tokenUri
						);
					}
					charmGranted = {
						text: cairn.value.charmConfig.text,
						symbol: cairn.value.charmConfig.symbol,
						isPrivate: usePrivateCharm
					};
				} catch (e) {
					console.error('Failed to grant charm on token:', e);
				}
			}
		}

		return json({
			success: true,
			visit: createdVisit
				? {
						uri: createdVisit.uri,
						cid: createdVisit.cid,
						...createdVisit.value
					}
				: { uri: resolvedVisitUri },
			token: tokenResponse,
			isPrivateForRaiser,
			...(charmGranted ? { charmGranted } : {})
		});
	} catch (error) {
		console.error('Token error:', error);
		return json({ error: 'Failed to leave token' }, { status: 500 });
	}
};
