import type { D1Database } from '@cloudflare/workers-types';
import {
	CairnAgent,
	LEXICONS,
	parseAtUri,
	type CairnDefinition,
	type CairnRecord,
	type CairnVisibility,
	type TokenDisplayRecord,
	type TokenRecord
} from '@cairn-garden/sdk';
import { getRuntimeEnv, type RuntimeEnv } from './env';
import { getAgentForHandle, resolveDidToHandle } from './pds';
import { isMockMode, resolveMockDidToHandle } from './mock-data';
import { getMockCairnAgent, type MockCairnAgent } from './mock-agent';
import { getStore } from './store';
import { listBlockedItems } from './blocklist';

export interface CairnSummary {
	uri: string;
	did: string;
	handle: string;
	name: string;
	title: string;
	description?: string;
	tags?: string[];
	visibility: CairnVisibility;
	createdAt: string;
}

export interface ResolvedToken {
	uri: string;
	cid?: string;
	authorDid: string;
	authorHandle: string;
	value: TokenRecord['value'];
	status: 'shown' | 'pending' | 'hidden';
	isOwnPending?: boolean;
}

export interface CairnTokensResult {
	visible: ResolvedToken[];
	pending: ResolvedToken[];
	shown: ResolvedToken[];
	hidden: ResolvedToken[];
	visibleCount: number;
}

export interface GetCairnTokensOptions {
	env?: RuntimeEnv | Partial<Env>;
	db?: D1Database;
	/** Optional pre-fetched public `garden.cairn.tokenDisplay` records to avoid N+1 PDS calls. */
	publicDisplays?: TokenDisplayRecord[];
	/** Optional pre-fetched private Space moderation decisions (from creator's Journal Space). */
	privateDisplays?: TokenDisplayRecord[];
	/** Optional authenticated creator agent to fetch private moderation decisions automatically. */
	creatorAgent?: CairnAgent | MockCairnAgent;
}

const USER_AGENT = 'cairn.garden/0.2';
const EXTERNAL_TIMEOUT_MS = 3000;
const RELAY_CACHE_TTL_SECONDS = 300; // 5 minutes
const RELAY_REPOS_KV_KEY = 'cairn:relay:repos';

const SLINGSHOT_BASE = 'https://slingshot.microcosm.blue';
const CONSTELLATION_BASE = 'https://constellation.microcosm.blue';

async function fetchJsonWithTimeout<T>(url: string): Promise<T | null> {
	try {
		const res = await fetch(url, {
			headers: {
				'User-Agent': USER_AGENT,
				Accept: 'application/json'
			},
			signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS)
		});
		if (!res.ok) return null;
		return (await res.json()) as T;
	} catch {
		return null;
	}
}

function normalizeVisibility(v: CairnVisibility | string | undefined): CairnVisibility {
	if (v === 'unlisted' || v === 'private') return v;
	return 'public';
}

function toCairnSummary(
	uri: string,
	did: string,
	handle: string,
	value: CairnDefinition
): CairnSummary {
	return {
		uri,
		did,
		handle: handle || did,
		name: value.name,
		title: value.title,
		description: value.description,
		tags: value.tags,
		visibility: normalizeVisibility(value.visibility),
		createdAt: value.createdAt
	};
}

async function mapWithConcurrency<T, R>(
	items: T[],
	limit: number,
	fn: (item: T) => Promise<R>
): Promise<R[]> {
	if (items.length === 0) return [];
	const results = new Array<R>(items.length);
	let index = 0;

	async function worker() {
		while (index < items.length) {
			const current = index++;
			results[current] = await fn(items[current]);
		}
	}

	const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker());
	await Promise.all(workers);
	return results;
}

// --- Write / Index Helpers ---

export async function indexCairn(
	record: CairnRecord,
	creatorHandle: string,
	db?: D1Database
): Promise<void> {
	let did: string;
	try {
		const parsed = parseAtUri(record.uri);
		if (parsed.isSpace) return;
		did = parsed.repo;
	} catch {
		return;
	}

	const visibility = normalizeVisibility(record.value.visibility);
	const now = new Date().toISOString();

	try {
		await getStore(db).upsertCairnSummary({
			uri: record.uri,
			did,
			handle: creatorHandle || did,
			name: record.value.name,
			title: record.value.title,
			description: record.value.description,
			tags: record.value.tags,
			visibility,
			createdAt: record.value.createdAt,
			updatedAt: now
		});
	} catch (error) {
		console.error('Failed to index cairn:', error);
	}
}

export async function removeIndexedCairn(
	cairnUri: string,
	db?: D1Database
): Promise<void> {
	try {
		await getStore(db).deleteCairnSummary(cairnUri);
	} catch (error) {
		console.error('Failed to remove indexed cairn:', error);
	}
}

export async function indexVisit(
	cairnUri: string,
	visitUri: string,
	db?: D1Database
): Promise<void> {
	if (!cairnUri || !visitUri) return;
	try {
		await getStore(db).addDiscoveryVisit(visitUri, cairnUri);
	} catch (error) {
		console.error('Failed to index visit:', error);
	}
}

export async function indexToken(
	cairnUri: string,
	tokenUri: string,
	db?: D1Database
): Promise<void> {
	if (!cairnUri || !tokenUri) return;
	try {
		await getStore(db).addDiscoveryToken(tokenUri, cairnUri);
	} catch (error) {
		console.error('Failed to index token:', error);
	}
}

// --- External ATProto Resolution Helpers ---

interface SlingshotRecordResponse<T> {
	uri?: string;
	cid?: string;
	value?: T;
}

async function fetchRecordViaSlingshot<T>(
	repo: string,
	collection: string,
	rkey: string
): Promise<{ uri: string; cid?: string; value: T } | null> {
	const url =
		`${SLINGSHOT_BASE}/xrpc/com.atproto.repo.getRecord` +
		`?repo=${encodeURIComponent(repo)}` +
		`&collection=${encodeURIComponent(collection)}` +
		`&rkey=${encodeURIComponent(rkey)}`;

	const data = await fetchJsonWithTimeout<SlingshotRecordResponse<T>>(url);
	if (!data?.value) return null;
	return {
		uri: data.uri || `at://${repo}/${collection}/${rkey}`,
		cid: data.cid,
		value: data.value
	};
}

interface ConstellationBacklinkItem {
	did: string;
	collection: string;
	rkey: string;
}

interface ConstellationBacklinksResponse {
	total?: number;
	linking_records?: ConstellationBacklinkItem[];
	records?: ConstellationBacklinkItem[];
	cursor?: string;
}

async function fetchConstellationBacklinks(
	subjectUri: string,
	source: string,
	maxPages = 5
): Promise<{ uris: string[]; total: number }> {
	const uris: string[] = [];
	let total = 0;
	let cursor: string | undefined;

	for (let page = 0; page < maxPages; page++) {
		const params = new URLSearchParams({
			subject: subjectUri,
			source,
			limit: '100'
		});
		if (cursor) {
			params.set('cursor', cursor);
		}

		const url = `${CONSTELLATION_BASE}/xrpc/blue.microcosm.links.getBacklinks?${params.toString()}`;
		const data = await fetchJsonWithTimeout<ConstellationBacklinksResponse>(url);
		if (!data) break;

		if (typeof data.total === 'number' && data.total > total) {
			total = data.total;
		}

		const items = data.linking_records ?? data.records ?? [];
		for (const item of items) {
			if (item.did && item.collection && item.rkey) {
				uris.push(`at://${item.did}/${item.collection}/${item.rkey}`);
			}
		}

		if (!data.cursor || items.length === 0) break;
		cursor = data.cursor;
	}

	return { uris, total: Math.max(total, uris.length) };
}

interface RelayReposResponse {
	repos?: Array<{ did: string }>;
}

async function listRelayCairnRepoDids(
	env?: RuntimeEnv | Partial<Env>,
	db?: D1Database
): Promise<string[]> {
	const store = getStore(db);
	try {
		const cached = await store.kvGet<string[]>(RELAY_REPOS_KV_KEY);
		if (Array.isArray(cached)) {
			return cached;
		}
	} catch {
		// fall through to network fetch
	}

	const resolved = getRuntimeEnv(env);
	const relayBase = resolved.ATPROTO_RELAY_URL || 'https://relay1.us-east.bsky.network';
	const url =
		`${relayBase}/xrpc/com.atproto.sync.listReposByCollection` +
		`?collection=${encodeURIComponent(LEXICONS.definition)}&limit=100`;

	const data = await fetchJsonWithTimeout<RelayReposResponse>(url);
	const dids = (data?.repos ?? [])
		.map((r) => r.did)
		.filter((d): d is string => typeof d === 'string' && d.startsWith('did:'));

	if (dids.length > 0) {
		await store.kvSet(RELAY_REPOS_KV_KEY, dids, RELAY_CACHE_TTL_SECONDS).catch(() => {});
	}

	return dids;
}

// --- Public Resolution & Discovery API ---

export async function resolveCairnSummary(
	uri: string,
	env?: RuntimeEnv | Partial<Env>,
	db?: D1Database
): Promise<CairnSummary | null> {
	if (!uri) return null;

	let parsed: ReturnType<typeof parseAtUri>;
	try {
		parsed = parseAtUri(uri);
	} catch {
		return null;
	}

	if (parsed.isSpace) {
		if (isMockMode(env)) {
			const record = await getMockCairnAgent().getCairnByUri(uri);
			if (!record) return null;
			const handle = resolveMockDidToHandle(parsed.authority) ?? parsed.authority;
			return toCairnSummary(record.uri, parsed.authority, handle, record.value);
		}
		return null;
	}

	if (parsed.collection !== LEXICONS.definition) {
		return null;
	}

	if (isMockMode(env)) {
		const record = await getMockCairnAgent().getCairnByUri(uri);
		if (!record) return null;
		const handle = resolveMockDidToHandle(parsed.repo) ?? parsed.repo;
		return toCairnSummary(record.uri, parsed.repo, handle, record.value);
	}

	const store = getStore(db);

	// 1. Check D1 / store cache
	try {
		const cached = await store.getCairnSummary(uri);
		if (cached && cached.name && cached.title) {
			return {
				uri: cached.uri,
				did: cached.did,
				handle: cached.handle,
				name: cached.name,
				title: cached.title,
				description: cached.description,
				tags: cached.tags,
				visibility: cached.visibility,
				createdAt: cached.createdAt
			};
		}
	} catch {
		// continue to network lookup
	}

	// 2. Try Slingshot
	let value: CairnDefinition | null = null;
	const slingshot = await fetchRecordViaSlingshot<CairnDefinition>(
		parsed.repo,
		parsed.collection,
		parsed.rkey
	);
	if (slingshot?.value?.name && slingshot.value.title) {
		value = slingshot.value;
	}

	// 3. Fallback to direct PDS getRecord
	if (!value) {
		try {
			const agent = await getAgentForHandle(parsed.repo, env, db);
			if (agent) {
				const cairnAgent = new CairnAgent({ agent });
				const record = await cairnAgent.getCairnByUri(uri);
				if (record?.value?.name && record.value.title) {
					value = record.value;
				}
			}
		} catch {
			// ignore PDS failure
		}
	}

	if (!value) return null;

	const verifiedHandle = (await resolveDidToHandle(parsed.repo, env, db)) ?? parsed.repo;
	const summary = toCairnSummary(uri, parsed.repo, verifiedHandle, value);

	await store
		.upsertCairnSummary({
			...summary,
			updatedAt: new Date().toISOString()
		})
		.catch(() => {});

	return summary;
}

export async function listDiscoverableCairns(
	limit = 50,
	env?: RuntimeEnv | Partial<Env>,
	db?: D1Database
): Promise<CairnSummary[]> {
	const blocked = await listBlockedItems(db).catch(() => []);
	const blockedTargets = new Set(blocked.map((b) => b.target));

	const isAllowed = (summary: CairnSummary): boolean =>
		summary.visibility === 'public' &&
		!blockedTargets.has(summary.uri) &&
		!blockedTargets.has(summary.did);

	if (isMockMode(env)) {
		const all = getMockCairnAgent().listAllCairns();
		const summaries: CairnSummary[] = [];

		for (const record of all) {
			let did = '';
			try {
				const parsed = parseAtUri(record.uri);
				if (parsed.isSpace) continue;
				did = parsed.repo;
			} catch {
				continue;
			}
			const handle = resolveMockDidToHandle(did) ?? did;
			const summary = toCairnSummary(record.uri, did, handle, record.value);
			if (isAllowed(summary)) {
				summaries.push(summary);
			}
		}

		summaries.sort(
			(a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
		);
		return summaries.slice(0, limit);
	}

	const store = getStore(db);
	const byUri = new Map<string, CairnSummary>();

	// 1. Read D1 public discovery index
	try {
		const indexed = await store.listPublicCairnSummaries(Math.max(limit * 2, 100));
		for (const row of indexed) {
			const summary: CairnSummary = {
				uri: row.uri,
				did: row.did,
				handle: row.handle,
				name: row.name,
				title: row.title,
				description: row.description,
				tags: row.tags,
				visibility: row.visibility,
				createdAt: row.createdAt
			};
			if (isAllowed(summary)) {
				byUri.set(summary.uri, summary);
			}
		}
	} catch (error) {
		console.error('Failed to list public cairns from store:', error);
	}

	// 2. Backfill from ATProto relay listReposByCollection (5-min cached)
	const relayDids = await listRelayCairnRepoDids(env, db);
	const cappedDids = relayDids.filter((did) => !blockedTargets.has(did)).slice(0, 25);

	await mapWithConcurrency(cappedDids, 6, async (did) => {
		try {
			const [agent, verifiedHandle] = await Promise.all([
				getAgentForHandle(did, env, db),
				resolveDidToHandle(did, env, db)
			]);
			if (!agent) return;
			const cairnAgent = new CairnAgent({ agent });
			const { records } = await cairnAgent.listCairns(did, { limit: 20 });
			const handle = verifiedHandle ?? did;

			for (const record of records) {
				const summary = toCairnSummary(record.uri, did, handle, record.value);
				if (!isAllowed(summary)) continue;
				if (byUri.has(summary.uri)) continue;

				byUri.set(summary.uri, summary);
				store
					.upsertCairnSummary({
						...summary,
						updatedAt: new Date().toISOString()
					})
					.catch(() => {});
			}
		} catch {
			// ignore individual PDS errors
		}
	});

	const results = Array.from(byUri.values()).filter(isAllowed);
	results.sort(
		(a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
	);
	return results.slice(0, limit);
}

async function resolveTokenRecord(
	tokenUri: string,
	env?: RuntimeEnv | Partial<Env>
): Promise<{
	uri: string;
	cid?: string;
	authorDid: string;
	value: TokenRecord['value'];
} | null> {
	let parsed: ReturnType<typeof parseAtUri>;
	try {
		parsed = parseAtUri(tokenUri);
	} catch {
		return null;
	}

	if (parsed.isSpace || parsed.collection !== LEXICONS.token) {
		return null;
	}

	const slingshot = await fetchRecordViaSlingshot<TokenRecord['value']>(
		parsed.repo,
		parsed.collection,
		parsed.rkey
	);
	if (slingshot?.value) {
		return {
			uri: tokenUri,
			cid: slingshot.cid,
			authorDid: parsed.repo,
			value: slingshot.value
		};
	}

	try {
		const agent = await getAgentForHandle(parsed.repo, env);
		if (!agent) return null;
		const response = await agent.com.atproto.repo.getRecord({
			repo: parsed.repo,
			collection: parsed.collection,
			rkey: parsed.rkey
		});
		return {
			uri: tokenUri,
			cid: response.data.cid,
			authorDid: parsed.repo,
			value: response.data.value as unknown as TokenRecord['value']
		};
	} catch {
		return null;
	}
}

export async function getCairnTokens(
	cairnUri: string,
	creatorDid: string,
	moderationMode: 'review' | 'open',
	viewerDid?: string | null,
	options?: GetCairnTokensOptions
): Promise<CairnTokensResult> {
	const env = options?.env;
	const db = options?.db;

	const rawTokens: Array<{
		uri: string;
		cid?: string;
		authorDid: string;
		value: TokenRecord['value'];
	}> = [];
	let publicDisplays: TokenDisplayRecord[] = [];
	let privateDisplays: TokenDisplayRecord[] = options?.privateDisplays ?? [];

	if (isMockMode(env)) {
		const mockAgent = getMockCairnAgent();
		const seen = new Set<string>();
		for (const token of mockAgent.listTokensForCairn(cairnUri)) {
			if (seen.has(token.uri)) continue;
			seen.add(token.uri);
			let authorDid = '';
			try {
				const parsed = parseAtUri(token.uri);
				if (parsed.isSpace) continue;
				authorDid = parsed.repo;
			} catch {
				continue;
			}
			rawTokens.push({
				uri: token.uri,
				cid: token.cid,
				authorDid,
				value: token.value
			});
		}
		publicDisplays = await mockAgent.listTokenDisplays(creatorDid, cairnUri);
		if (!options?.privateDisplays && creatorDid === mockAgent.did) {
			privateDisplays = await mockAgent.listPrivateTokenDisplays(cairnUri);
		}
	} else {
		const store = getStore(db);
		const [indexedUris, backlinks, fetchedPublicDisplays, fetchedPrivateDisplays] =
			await Promise.all([
				store.listDiscoveryTokenUris(cairnUri).catch(() => [] as string[]),
				fetchConstellationBacklinks(cairnUri, `${LEXICONS.token}:cairn`),
				options?.publicDisplays
					? Promise.resolve(options.publicDisplays)
					: (async (): Promise<TokenDisplayRecord[]> => {
							try {
								const agent = await getAgentForHandle(creatorDid, env, db);
								if (!agent) return [];
								const cairnAgent = new CairnAgent({ agent });
								return await cairnAgent.listTokenDisplays(creatorDid, cairnUri);
							} catch {
								return [];
							}
						})(),
				options?.privateDisplays
					? Promise.resolve(options.privateDisplays)
					: options?.creatorAgent
						? options.creatorAgent
								.listPrivateTokenDisplays(cairnUri)
								.catch(() => [] as TokenDisplayRecord[])
						: Promise.resolve([] as TokenDisplayRecord[])
			]);

		const uriSet = new Set<string>([...indexedUris, ...backlinks.uris]);
		publicDisplays = fetchedPublicDisplays;
		privateDisplays = fetchedPrivateDisplays;

		const resolved = await mapWithConcurrency(Array.from(uriSet), 10, (tokenUri) =>
			resolveTokenRecord(tokenUri, env)
		);
		for (const item of resolved) {
			if (item && item.value.cairn === cairnUri) {
				rawTokens.push(item);
			}
		}
	}

	rawTokens.sort(
		(a, b) =>
			new Date(b.value.createdAt).getTime() - new Date(a.value.createdAt).getTime()
	);

	// Merge public + private Space display decisions (most recent updatedAt wins)
	const displayMap = new Map<
		string,
		{ status: 'shown' | 'hidden'; updatedAt: number }
	>();
	for (const record of [...publicDisplays, ...privateDisplays]) {
		if (record.value.cairn !== cairnUri || !record.value.token) continue;
		const ts = new Date(record.value.updatedAt || 0).getTime();
		const existing = displayMap.get(record.value.token);
		if (!existing || ts >= existing.updatedAt) {
			displayMap.set(record.value.token, { status: record.value.status, updatedAt: ts });
		}
	}

	const uniqueAuthors = Array.from(new Set(rawTokens.map((t) => t.authorDid)));
	const authorHandles = new Map<string, string>();
	await mapWithConcurrency(uniqueAuthors, 10, async (did) => {
		const handle = isMockMode(env)
			? (resolveMockDidToHandle(did) ?? did)
			: ((await resolveDidToHandle(did, env, db)) ?? did);
		authorHandles.set(did, handle);
	});

	const visible: ResolvedToken[] = [];
	const pending: ResolvedToken[] = [];
	const shown: ResolvedToken[] = [];
	const hidden: ResolvedToken[] = [];

	for (const token of rawTokens) {
		const decision = displayMap.get(token.uri)?.status;
		const status: 'shown' | 'pending' | 'hidden' =
			decision === 'shown'
				? 'shown'
				: decision === 'hidden'
					? 'hidden'
					: moderationMode === 'open'
						? 'shown'
						: 'pending';

		const authorHandle = authorHandles.get(token.authorDid) ?? token.authorDid;
		const base: ResolvedToken = {
			uri: token.uri,
			cid: token.cid,
			authorDid: token.authorDid,
			authorHandle,
			value: token.value,
			status
		};

		if (status === 'shown') {
			shown.push(base);
			visible.push(base);
		} else if (status === 'hidden') {
			hidden.push(base);
		} else {
			pending.push(base);
			if (viewerDid && token.authorDid === viewerDid) {
				visible.push({ ...base, isOwnPending: true });
			}
		}
	}

	const visibleCount = visible.filter((t) => !t.isOwnPending).length;

	return {
		visible,
		pending,
		shown,
		hidden,
		visibleCount
	};
}

export async function getCairnVisitCount(
	cairnUri: string,
	env?: RuntimeEnv | Partial<Env>,
	db?: D1Database
): Promise<number> {
	if (!cairnUri) return 0;

	if (isMockMode(env)) {
		const mockVisits = getMockCairnAgent().listVisitsForCairn(cairnUri);
		const storeVisits = await getStore(db)
			.listDiscoveryVisitUris(cairnUri)
			.catch(() => [] as string[]);
		const merged = new Set<string>([
			...mockVisits.map((v) => v.uri),
			...storeVisits
		]);
		return merged.size;
	}

	const [indexedUris, backlinks] = await Promise.all([
		getStore(db)
			.listDiscoveryVisitUris(cairnUri)
			.catch(() => [] as string[]),
		fetchConstellationBacklinks(cairnUri, `${LEXICONS.visit}:cairn`)
	]);

	const unique = new Set<string>([...indexedUris, ...backlinks.uris]);
	return Math.max(unique.size, backlinks.total);
}

export async function getPendingTokenCount(
	cairnUri: string,
	creatorDid: string,
	moderationMode: 'review' | 'open',
	options?: GetCairnTokensOptions
): Promise<number> {
	if (moderationMode !== 'review') return 0;

	const env = options?.env;
	const db = options?.db;

	if (isMockMode(env)) {
		const result = await getCairnTokens(
			cairnUri,
			creatorDid,
			moderationMode,
			null,
			options
		);
		return result.pending.length;
	}

	// Lightweight URI-only pending count: avoids Slingshot record fetches and
	// per-author PLC/DoH handle resolutions during SSR (e.g. /journal).
	const [indexedUris, backlinks, publicDisplays, privateDisplays] = await Promise.all([
		getStore(db)
			.listDiscoveryTokenUris(cairnUri)
			.catch(() => [] as string[]),
		fetchConstellationBacklinks(cairnUri, `${LEXICONS.token}:cairn`, 1),
		options?.publicDisplays
			? Promise.resolve(options.publicDisplays)
			: (async (): Promise<TokenDisplayRecord[]> => {
					try {
						const agent = await getAgentForHandle(creatorDid, env, db);
						if (!agent) return [];
						const cairnAgent = new CairnAgent({ agent });
						return await cairnAgent.listTokenDisplays(creatorDid, cairnUri);
					} catch {
						return [];
					}
				})(),
		options?.privateDisplays
			? Promise.resolve(options.privateDisplays)
			: Promise.resolve([] as TokenDisplayRecord[])
	]);

	const tokenUris = new Set<string>([...indexedUris, ...backlinks.uris]);
	if (tokenUris.size === 0) return 0;

	const decided = new Set<string>();
	for (const record of [...publicDisplays, ...privateDisplays]) {
		if (record.value.cairn === cairnUri && record.value.token) {
			decided.add(record.value.token);
		}
	}

	let pendingCount = 0;
	for (const uri of tokenUris) {
		if (!decided.has(uri)) {
			pendingCount += 1;
		}
	}
	return pendingCount;
}
