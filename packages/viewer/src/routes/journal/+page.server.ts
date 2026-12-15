import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import type {
	CairnRecord,
	HistoryRecord,
	TokenDisplayRecord,
	VisitRecord
} from '@cairn-garden/sdk';
import {
	getAuthenticatedAgent,
	getPublicCairnAgent,
	isSpacesEnabled
} from '$lib/server/session';
import { resolveDidToHandle } from '$lib/server/pds';
import {
	getPendingTokenCount,
	resolveCairnSummary,
	type CairnSummary
} from '$lib/server/discovery';
import { getPassiveViewCount } from '$lib/server/counts';
import { isMockMode, MOCK_USER } from '$lib/server/mock-data';
import { getMockCairnAgent } from '$lib/server/mock-agent';
import { toPlainData } from '$lib/server/pojo';

export interface JournalVisitItem {
	uri: string;
	cairnUri: string;
	createdAt: string;
	reflection?: string;
	isPrivate: boolean;
}

export interface JournalHistoryItem {
	uri: string;
	cairnUri: string;
	receivedAt: string;
	symbol?: string;
	text?: string;
	isPrivate: boolean;
}

export const load: PageServerLoad = async (event) => {
	const { locals } = event;
	if (!locals.session) {
		throw redirect(303, '/login');
	}

	const did = locals.session.did;
	// Use fast public PDS reads (zero OAuth/DPoP CPU overhead) unless Spaces are enabled.
	const auth = isSpacesEnabled(locals.runtimeEnv)
		? await getAuthenticatedAgent(event)
		: await getPublicCairnAgent(did, locals.runtimeEnv, locals.db, locals.session.handle);
	const userHandle =
		locals.session.handle ||
		auth?.handle ||
		(await resolveDidToHandle(did, locals.runtimeEnv, locals.db)) ||
		null;
	const userIdentifier = userHandle || did;
	const spacesSupported = auth?.spacesSupported ?? false;
	const cairnAgent = auth?.cairnAgent ?? null;

	const [
		publicCharm,
		privateCharm,
		publicHistoryRes,
		privateHistory,
		cairnsRes,
		publicVisitsRes,
		privateVisits,
		tokensRes,
		allPublicDisplays,
		allPrivateDisplays
	] = await Promise.all([
		cairnAgent ? cairnAgent.getCharm().catch(() => null) : Promise.resolve(null),
		cairnAgent && spacesSupported
			? cairnAgent.getPrivateCharm().catch(() => null)
			: Promise.resolve(null),
		cairnAgent
			? cairnAgent.getCharmHistory({ limit: 15 }).catch(() => ({ records: [] as HistoryRecord[] }))
			: Promise.resolve({ records: [] as HistoryRecord[] }),
		cairnAgent && spacesSupported
			? cairnAgent.getPrivateCharmHistory().catch(() => [] as HistoryRecord[])
			: Promise.resolve([] as HistoryRecord[]),
		cairnAgent
			? cairnAgent.listCairns(did, { limit: 30 }).catch(() => ({ records: [] as CairnRecord[] }))
			: Promise.resolve({ records: [] as CairnRecord[] }),
		cairnAgent
			? cairnAgent.getVisits({ limit: 20 }).catch(() => ({ records: [] as VisitRecord[] }))
			: Promise.resolve({ records: [] as VisitRecord[] }),
		cairnAgent && spacesSupported
			? cairnAgent.listPrivateVisits().catch(() => [] as VisitRecord[])
			: Promise.resolve([] as VisitRecord[]),
		cairnAgent
			? cairnAgent.getTokens({ limit: 20 }).catch(() => ({ records: [] }))
			: Promise.resolve({ records: [] }),
		cairnAgent
			? cairnAgent.listTokenDisplays(did).catch(() => [] as TokenDisplayRecord[])
			: Promise.resolve([] as TokenDisplayRecord[]),
		cairnAgent && spacesSupported
			? cairnAgent.listPrivateTokenDisplays().catch(() => [] as TokenDisplayRecord[])
			: Promise.resolve([] as TokenDisplayRecord[])
	]);

	// Include all mock Circle cairns in mock mode so Circle visibility shows in Journal
	const raisedRecords: CairnRecord[] = [...cairnsRes.records];
	if (isMockMode(locals.runtimeEnv) && did === MOCK_USER.did) {
		for (const circleCairn of getMockCairnAgent().listCircleCairns()) {
			if (!raisedRecords.some((c) => c.uri === circleCairn.uri)) {
				raisedRecords.push(circleCairn);
			}
		}
	}

	const visits: JournalVisitItem[] = [
		...publicVisitsRes.records.map((v) => ({
			uri: v.uri,
			cairnUri: v.value.cairn,
			createdAt: v.value.createdAt,
			reflection: v.value.reflection,
			isPrivate: false
		})),
		...privateVisits.map((v) => ({
			uri: v.uri,
			cairnUri: v.value.cairn,
			createdAt: v.value.createdAt,
			reflection: v.value.reflection,
			isPrivate: true
		}))
	].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

	const history: JournalHistoryItem[] = [
		...publicHistoryRes.records.map((h) => ({
			uri: h.uri,
			cairnUri: h.value.cairn,
			receivedAt: h.value.receivedAt,
			symbol: h.value.content?.symbol,
			text: h.value.content?.text,
			isPrivate: false
		})),
		...privateHistory.map((h) => ({
			uri: h.uri,
			cairnUri: h.value.cairn,
			receivedAt: h.value.receivedAt,
			symbol: h.value.content?.symbol,
			text: h.value.content?.text,
			isPrivate: true
		}))
	].sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime());

	// Pre-seed summaries with own raised cairns, then resolve external cairn URIs
	const summaries: Record<string, CairnSummary | null> = {};
	for (const record of raisedRecords) {
		summaries[record.uri] = {
			uri: record.uri,
			did,
			handle: userIdentifier,
			name: record.value.name,
			title: record.value.title,
			description: record.value.description,
			tags: record.value.tags,
			visibility:
				record.value.visibility === 'private' || record.value.visibility === 'unlisted'
					? record.value.visibility
					: 'public',
			createdAt: record.value.createdAt
		};
	}

	const urisToResolve = new Set<string>();
	if (publicCharm?.value.cairn && !(publicCharm.value.cairn in summaries)) {
		urisToResolve.add(publicCharm.value.cairn);
	}
	if (privateCharm?.value.cairn && !(privateCharm.value.cairn in summaries)) {
		urisToResolve.add(privateCharm.value.cairn);
	}
	for (const item of visits) {
		if (item.cairnUri && !(item.cairnUri in summaries)) {
			urisToResolve.add(item.cairnUri);
		}
	}
	for (const item of tokensRes.records) {
		if (item.value.cairn && !(item.value.cairn in summaries)) {
			urisToResolve.add(item.value.cairn);
		}
	}
	for (const item of history) {
		if (item.cairnUri && !(item.cairnUri in summaries)) {
			urisToResolve.add(item.cairnUri);
		}
	}

	const [resolvedExternal, raisedStatsEntries] = await Promise.all([
		Promise.all(
			Array.from(urisToResolve).map(async (uri) => {
				const summary = await resolveCairnSummary(
					uri,
					locals.runtimeEnv,
					locals.db
				).catch(() => null);
				return [uri, summary] as const;
			})
		),
		Promise.all(
			raisedRecords.map(async (record) => {
				const moderationMode =
					record.value.moderation?.mode === 'open' ? 'open' : 'review';
				const [pendingCount, viewCount] = await Promise.all([
					getPendingTokenCount(record.uri, did, moderationMode, {
						env: locals.runtimeEnv,
						db: locals.db,
						publicDisplays: allPublicDisplays,
						privateDisplays: allPrivateDisplays
					}).catch(() => 0),
					getPassiveViewCount(record.uri, locals.db).catch(() => 0)
				]);
				return [record.uri, { pendingCount, viewCount }] as const;
			})
		)
	]);

	for (const [uri, summary] of resolvedExternal) {
		summaries[uri] = summary;
	}

	const raisedStats: Record<string, { pendingCount: number; viewCount: number }> =
		Object.fromEntries(raisedStatsEntries);

	return toPlainData({
		did,
		userHandle,
		userIdentifier,
		spacesSupported,
		publicCharm,
		privateCharm,
		raisedCairns: raisedRecords,
		raisedStats,
		visits,
		tokens: tokensRes.records,
		history,
		summaries
	});
};
