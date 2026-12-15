import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import {
	CairnAgent,
	parseAtUri,
	type CairnRecord,
	type PrivateTokenRecord
} from '@cairn-garden/sdk';
import {
	getAuthenticatedAgent,
	getPublicCairnAgent,
	isSpacesEnabled
} from '$lib/server/session';
import { getAgentForHandle, resolveDidToHandle } from '$lib/server/pds';
import { isAdminDid } from '$lib/server/allowlist';
import { isCairnBlocked } from '$lib/server/blocklist';
import { getCairnTokens, getCairnVisitCount } from '$lib/server/discovery';
import { getPassiveViewCount, recordPassiveView } from '$lib/server/counts';
import {
	isMockMode,
	MOCK_USER,
	resolveMockDidToHandle,
	resolveMockHandleToDid
} from '$lib/server/mock-data';
import { getMockCairnAgent } from '$lib/server/mock-agent';
import { toPlainData } from '$lib/server/pojo';

export interface ResolvedPrivateToken extends PrivateTokenRecord {
	authorHandle: string;
}

async function loadCairn(
	handle: string,
	cairnName: string,
	runtimeEnv: App.Locals['runtimeEnv'],
	db?: App.Locals['db']
): Promise<CairnRecord | null> {
	if (isMockMode(runtimeEnv) && resolveMockHandleToDid(handle)) {
		const mockAgent = getMockCairnAgent();
		const found = await mockAgent.getCairn(handle, cairnName);
		if (found) return found;
		const resolvedMockDid = resolveMockHandleToDid(handle);
		if (resolvedMockDid === MOCK_USER.did) {
			const circleMatch = mockAgent
				.listCircleCairns()
				.find((c) => c.value.name === cairnName);
			if (circleMatch) return circleMatch;
		}
		return null;
	}

	const agent = await getAgentForHandle(handle, runtimeEnv, db);
	if (!agent) return null;

	const cairnAgent = new CairnAgent({ agent });
	try {
		return await cairnAgent.getCairn(handle, cairnName);
	} catch {
		return null;
	}
}

export const load: PageServerLoad = async (event) => {
	const { params, locals, request, url } = event;
	const decodedHandle = decodeURIComponent(params.handle);
	const decodedCairnName = decodeURIComponent(params.cairn);

	if (decodedHandle.startsWith('did:')) {
		const resolvedHandle = await resolveDidToHandle(
			decodedHandle,
			locals.runtimeEnv,
			locals.db
		);
		if (resolvedHandle) {
			throw redirect(
				302,
				`/c/${encodeURIComponent(resolvedHandle)}/${encodeURIComponent(decodedCairnName)}`
			);
		}
	}

	const cairn = await loadCairn(decodedHandle, decodedCairnName, locals.runtimeEnv, locals.db);
	if (!cairn) {
		throw error(404, 'Cairn not found');
	}

	let creatorDid: string;
	try {
		creatorDid = parseAtUri(cairn.uri).repo;
	} catch {
		creatorDid =
			(cairn.uri.startsWith('at:space/')
				? cairn.uri.split('/')[1]
				: cairn.uri.split('/')[2]) || '';
	}

	const isAdmin = locals.session
		? isAdminDid(locals.session.did, locals.runtimeEnv)
		: false;
	const isCreator = locals.session?.did === creatorDid;

	// Check moderation blocklist (admins can still inspect blocked cairns)
	const blocked = await isCairnBlocked(cairn.uri, creatorDid, locals.db).catch(() => false);
	if (blocked && !isAdmin) {
		return {
			status: 'blocked' as const,
			handle: decodedHandle,
			cairnName: decodedCairnName
		};
	}

	const spacesActive = isSpacesEnabled(locals.runtimeEnv);
	const needsOAuthForSpaces =
		spacesActive &&
		(cairn.value.visibility === 'private' ||
			Boolean(cairn.value.allowPrivateTokens) ||
			isCreator ||
			isMockMode(locals.runtimeEnv));
	const auth = locals.session
		? needsOAuthForSpaces
			? await getAuthenticatedAgent(event)
			: await getPublicCairnAgent(
					locals.session.did,
					locals.runtimeEnv,
					locals.db,
					locals.session.handle
				)
		: null;
	const spacesSupported = auth?.spacesSupported ?? false;

	// Check invite-only Circle cairn access
	if (cairn.value.visibility === 'private' && !isCreator) {
		let hasCircleAccess = false;
		if (auth && spacesSupported && cairn.value.spaceUri) {
			try {
				const members = await auth.cairnAgent.listCircleMembers(cairn.value.spaceUri);
				hasCircleAccess = members.some((m) => m.did === auth.did && m.read);
			} catch {
				hasCircleAccess = false;
			}
		}

		if (!hasCircleAccess) {
			return {
				status: 'private-restricted' as const,
				handle: decodedHandle,
				cairnName: decodedCairnName,
				isLoggedIn: Boolean(locals.session)
			};
		}
	}

	const moderationMode: 'review' | 'open' =
		cairn.value.moderation?.mode === 'open' ? 'open' : 'review';

	// Record privacy-preserving passive view
	const clientIp =
		request.headers.get('cf-connecting-ip')?.trim() ||
		request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
		request.headers.get('x-real-ip')?.trim() ||
		'anonymous';
	const viewerKey = locals.session?.did ?? clientIp;
	await recordPassiveView(cairn.uri, viewerKey, locals.runtimeEnv, locals.db).catch(() => false);

	const [
		visitCount,
		tokensResult,
		viewCount,
		currentCharm,
		currentPrivateCharm,
		publicVisits,
		privateVisits,
		rawPrivateTokens
	] = await Promise.all([
		getCairnVisitCount(cairn.uri, locals.runtimeEnv, locals.db).catch(() => 0),
		getCairnTokens(cairn.uri, creatorDid, moderationMode, locals.session?.did, {
			env: locals.runtimeEnv,
			db: locals.db,
			creatorAgent: isCreator && auth ? auth.cairnAgent : undefined
		}).catch(() => ({
			visible: [],
			pending: [],
			shown: [],
			hidden: [],
			visibleCount: 0
		})),
		isCreator ? getPassiveViewCount(cairn.uri, locals.db).catch(() => 0) : Promise.resolve(0),
		auth ? auth.cairnAgent.getCharm().catch(() => null) : Promise.resolve(null),
		auth && spacesSupported
			? auth.cairnAgent.getPrivateCharm().catch(() => null)
			: Promise.resolve(null),
		auth
			? auth.cairnAgent.getVisits({ limit: 100 }).catch(() => ({ records: [] }))
			: Promise.resolve({ records: [] }),
		auth && spacesSupported
			? auth.cairnAgent.listPrivateVisits().catch(() => [])
			: Promise.resolve([]),
		cairn.value.allowPrivateTokens &&
		cairn.value.privateTokensSpaceUri &&
		auth &&
		spacesSupported
			? auth.cairnAgent
					.listPrivateTokens(cairn.value.privateTokensSpaceUri)
					.catch(() => [] as PrivateTokenRecord[])
			: Promise.resolve([] as PrivateTokenRecord[])
	]);

	// Filter raiser-only private tokens: creator sees all, visitors see only their own
	const filteredPrivateTokens = rawPrivateTokens.filter(
		(t) => isCreator || (auth && t.authorDid === auth.did)
	);

	const resolvedPrivateTokens: ResolvedPrivateToken[] = await Promise.all(
		filteredPrivateTokens.map(async (t) => {
			const authorHandle = isMockMode(locals.runtimeEnv)
				? (resolveMockDidToHandle(t.authorDid) ?? t.authorDid)
				: ((await resolveDidToHandle(t.authorDid, locals.runtimeEnv)) ?? t.authorDid);
			return { ...t, authorHandle };
		})
	);

	const existingPublicVisit = publicVisits.records.find((v) => v.value.cairn === cairn.uri);
	const existingPrivateVisit = privateVisits.find((v) => v.value.cairn === cairn.uri);
	const hasVisited = Boolean(existingPublicVisit || existingPrivateVisit);
	const initialVisitUri = existingPublicVisit?.uri ?? existingPrivateVisit?.uri ?? null;

	return toPlainData({
		status: 'ok' as const,
		origin: url.origin,
		handle: decodedHandle,
		cairnName: decodedCairnName,
		cairn,
		creatorDid,
		isCreator,
		isAdmin,
		blockedNotice: blocked && isAdmin,
		moderationMode,
		visitCount,
		tokensResult,
		privateTokens: resolvedPrivateTokens,
		viewCount,
		hasVisited,
		initialVisitUri,
		currentCharm,
		currentPrivateCharm,
		spacesSupported
	});
};
