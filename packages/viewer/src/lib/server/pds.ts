import type { D1Database } from '@cloudflare/workers-types';
import type { AtpAgent } from '@atproto/api';
import { isMockMode, resolveMockDidToHandle, resolveMockHandleToDid } from './mock-data';
import type { RuntimeEnv } from './env';
import { getStore } from './store';

const POSITIVE_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const POSITIVE_D1_TTL_SECONDS = 15 * 60; // 15 minutes
const NEGATIVE_CACHE_TTL_MS = 60 * 1000; // 1 minute
const MAX_CACHE_ENTRIES = 1000;
const FETCH_TIMEOUT_MS = 4000;
const USER_AGENT = 'cairn.garden/0.2';

interface DidDocument {
	id?: string;
	alsoKnownAs?: string[];
	service?: Array<{
		id?: string;
		type?: string;
		serviceEndpoint?: string;
	}>;
}

interface CacheEntry<T> {
	value: T;
	expiresAt: number;
}

const didToHandleCache = new Map<string, CacheEntry<string | null>>();
const didDocCache = new Map<string, CacheEntry<DidDocument | null>>();
const handleToDidCache = new Map<string, CacheEntry<string | null>>();

function setBoundedCache<T>(
	map: Map<string, CacheEntry<T>>,
	key: string,
	value: T,
	ttlMs: number
): void {
	if (map.size >= MAX_CACHE_ENTRIES && !map.has(key)) {
		const oldest = map.keys().next().value;
		if (oldest !== undefined) {
			map.delete(oldest);
		}
	}
	map.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function getCached<T>(map: Map<string, CacheEntry<T>>, key: string): T | undefined {
	const entry = map.get(key);
	if (!entry) return undefined;
	if (entry.expiresAt <= Date.now()) {
		map.delete(key);
		return undefined;
	}
	return entry.value;
}

const DID_PLC_RE = /^did:plc:[a-z2-7]{24}$/;
const DID_WEB_RE = /^did:web:[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

/**
 * Resolve a DID document directly via PLC directory or `did:web` HTTPS fetch,
 * with in-memory + D1 `kv_store` (15-min TTL) caching.
 */
export async function resolveDidDocument(
	did: string,
	db?: D1Database
): Promise<DidDocument | null> {
	if (!did) return null;

	const cached = getCached(didDocCache, did);
	if (cached !== undefined) return cached;

	if (db) {
		try {
			const stored = await getStore(db).kvGet<DidDocument>(`pds:diddoc:${did}`);
			if (stored && stored.id === did) {
				setBoundedCache(didDocCache, did, stored, POSITIVE_CACHE_TTL_MS);
				return stored;
			}
		} catch {
			// continue to network fetch
		}
	}

	let docUrl: string;
	if (DID_PLC_RE.test(did)) {
		docUrl = `https://plc.directory/${encodeURIComponent(did)}`;
	} else if (DID_WEB_RE.test(did)) {
		const host = did.slice('did:web:'.length);
		docUrl = `https://${host}/.well-known/did.json`;
	} else {
		return null;
	}

	try {
		const res = await fetch(docUrl, {
			headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
			signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
		});
		if (!res.ok) {
			setBoundedCache(didDocCache, did, null, NEGATIVE_CACHE_TTL_MS);
			return null;
		}
		const doc = (await res.json()) as DidDocument;
		if (doc?.id !== did) {
			setBoundedCache(didDocCache, did, null, NEGATIVE_CACHE_TTL_MS);
			return null;
		}
		setBoundedCache(didDocCache, did, doc, POSITIVE_CACHE_TTL_MS);
		if (db) {
			await getStore(db)
				.kvSet(`pds:diddoc:${did}`, doc, POSITIVE_D1_TTL_SECONDS)
				.catch(() => {});
		}
		return doc;
	} catch {
		return null;
	}
}

/**
 * Resolve an ATProto handle to its DID using DNS-over-HTTPS (Cloudflare DoH)
 * and HTTP `.well-known/atproto-did`, with public XRPC fallback and D1 caching.
 */
export async function resolveHandleToDid(
	handleOrDid: string,
	env?: RuntimeEnv | Partial<Env>,
	db?: D1Database
): Promise<string | null> {
	if (!handleOrDid) return null;
	if (handleOrDid.startsWith('did:')) return handleOrDid;

	const handle = handleOrDid.trim().toLowerCase().replace(/^@/, '');
	if (!handle) return null;

	if (isMockMode(env)) {
		const mockDid = resolveMockHandleToDid(handle);
		if (mockDid) return mockDid;
	}

	const cached = getCached(handleToDidCache, handle);
	if (cached !== undefined) return cached;

	if (db) {
		try {
			const stored = await getStore(db).kvGet<string>(`pds:h2d:${handle}`);
			if (typeof stored === 'string' && stored.startsWith('did:')) {
				setBoundedCache(handleToDidCache, handle, stored, POSITIVE_CACHE_TTL_MS);
				return stored;
			}
		} catch {
			// continue to network lookup
		}
	}

	const persistPositive = async (did: string): Promise<string> => {
		setBoundedCache(handleToDidCache, handle, did, POSITIVE_CACHE_TTL_MS);
		if (db) {
			await getStore(db)
				.kvSet(`pds:h2d:${handle}`, did, POSITIVE_D1_TTL_SECONDS)
				.catch(() => {});
		}
		return did;
	};

	// 1. Try DNS TXT `_atproto.<handle>` via Cloudflare DNS-over-HTTPS
	try {
		const dohUrl = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(`_atproto.${handle}`)}&type=TXT`;
		const dohRes = await fetch(dohUrl, {
			headers: { Accept: 'application/dns-json', 'User-Agent': USER_AGENT },
			signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
		});
		if (dohRes.ok) {
			const data = (await dohRes.json()) as { Answer?: Array<{ data?: string }> };
			for (const answer of data.Answer ?? []) {
				const raw = (answer.data ?? '').replace(/^"|"$/g, '').trim();
				if (raw.startsWith('did=')) {
					const did = raw.slice('did='.length).trim();
					if (did.startsWith('did:')) {
						return persistPositive(did);
					}
				}
			}
		}
	} catch {
		// fall through to HTTP well-known
	}

	// 2. Try HTTP well-known `https://<handle>/.well-known/atproto-did`
	try {
		const wellKnownRes = await fetch(`https://${handle}/.well-known/atproto-did`, {
			headers: { 'User-Agent': USER_AGENT },
			signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
		});
		if (wellKnownRes.ok) {
			const text = (await wellKnownRes.text()).trim();
			if (text.startsWith('did:')) {
				return persistPositive(text);
			}
		}
	} catch {
		// fall through to public AppView resolver
	}

	// 3. Fallback to Bluesky public identity resolver XRPC
	try {
		const apiRes = await fetch(
			`https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(handle)}`,
			{
				headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
				signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
			}
		);
		if (apiRes.ok) {
			const data = (await apiRes.json()) as { did?: string };
			if (typeof data.did === 'string' && data.did.startsWith('did:')) {
				return persistPositive(data.did);
			}
		}
	} catch {
		// ignore
	}

	setBoundedCache(handleToDidCache, handle, null, NEGATIVE_CACHE_TTL_MS);
	return null;
}

/**
 * Resolve a DID to its ATProto handle with bidirectional verification,
 * backed by in-memory + D1 `kv_store` (15-min TTL) caching.
 */
export async function resolveDidToHandle(
	did: string,
	env?: RuntimeEnv | Partial<Env>,
	db?: D1Database
): Promise<string | null> {
	if (!did) return null;

	if (isMockMode(env)) {
		const mockHandle = resolveMockDidToHandle(did);
		if (mockHandle) return mockHandle;
	}

	const cached = getCached(didToHandleCache, did);
	if (cached !== undefined) return cached;

	if (db) {
		try {
			const stored = await getStore(db).kvGet<string>(`pds:d2h:${did}`);
			if (typeof stored === 'string' && stored.length > 0) {
				setBoundedCache(didToHandleCache, did, stored, POSITIVE_CACHE_TTL_MS);
				return stored;
			}
		} catch {
			// continue to DID document lookup
		}
	}

	try {
		const didDoc = await resolveDidDocument(did, db);
		if (!didDoc?.alsoKnownAs?.length) {
			setBoundedCache(didToHandleCache, did, null, NEGATIVE_CACHE_TTL_MS);
			return null;
		}

		for (const uri of didDoc.alsoKnownAs) {
			if (!uri.startsWith('at://')) continue;
			const claimedHandle = uri.slice('at://'.length).trim().toLowerCase();
			if (!claimedHandle) continue;

			const resolvedDid = await resolveHandleToDid(claimedHandle, env, db);
			if (resolvedDid === did) {
				setBoundedCache(didToHandleCache, did, claimedHandle, POSITIVE_CACHE_TTL_MS);
				if (db) {
					await getStore(db)
						.kvSet(`pds:d2h:${did}`, claimedHandle, POSITIVE_D1_TTL_SECONDS)
						.catch(() => {});
				}
				return claimedHandle;
			}
		}

		setBoundedCache(didToHandleCache, did, null, NEGATIVE_CACHE_TTL_MS);
		return null;
	} catch (error) {
		console.error('Failed to resolve DID to handle:', error);
		return null;
	}
}

/**
 * Resolve the HTTPS PDS service endpoint URL for a DID or handle,
 * backed by in-memory + D1 DID document caching.
 */
export async function resolvePdsEndpoint(
	handleOrDid: string,
	env?: RuntimeEnv | Partial<Env>,
	db?: D1Database
): Promise<string | null> {
	try {
		const did = handleOrDid.startsWith('did:')
			? handleOrDid
			: await resolveHandleToDid(handleOrDid, env, db);
		if (!did) return null;

		const didDoc = await resolveDidDocument(did, db);
		if (!didDoc?.service) return null;

		const pdsService = didDoc.service.find(
			(s) =>
				s.type === 'AtprotoPersonalDataServer' ||
				s.id === '#atproto_pds' ||
				s.id === `${did}#atproto_pds`
		);

		if (!pdsService || typeof pdsService.serviceEndpoint !== 'string') {
			return null;
		}

		const parsed = new URL(pdsService.serviceEndpoint);
		return parsed.protocol === 'https:' || parsed.protocol === 'http:'
			? parsed.origin
			: null;
	} catch (error) {
		console.error('Failed to resolve PDS endpoint:', error);
		return null;
	}
}

/** Alias preserved for backwards compatibility. */
export const resolvePds = resolvePdsEndpoint;

interface XrpcErrorBody {
	error?: string;
	message?: string;
}

class PublicXrpcError extends Error {
	error?: string;
	status: number;
	constructor(status: number, body?: XrpcErrorBody) {
		super(body?.message || body?.error || `XRPC request failed with status ${status}`);
		this.name = 'PublicXrpcError';
		this.error = body?.error;
		this.status = status;
	}
}

/**
 * Ultra-lightweight `fetch`-only public ATProto PDS client compatible with
 * `CairnAgent`'s read methods (`getRecord`, `listRecords`, `resolveHandle`).
 *
 * Avoids instantiating `@atproto/api`'s `AtpAgent` (which parses Bluesky's
 * full lexicon tree on every Worker invocation, costing ~50ms CPU) and returns
 * pure JSON POJOs without hydrating non-POJO `BlobRef` / `CID` class instances.
 */
export function createPublicPdsAgent(
	pdsUrl: string,
	env?: RuntimeEnv | Partial<Env>,
	db?: D1Database
): AtpAgent {
	const base = pdsUrl.replace(/\/+$/, '');

	async function xrpcGet<T>(nsid: string, params: Record<string, string | number | undefined>): Promise<{ data: T }> {
		const search = new URLSearchParams();
		for (const [k, v] of Object.entries(params)) {
			if (v !== undefined && v !== '') {
				search.set(k, String(v));
			}
		}
		const url = `${base}/xrpc/${nsid}?${search.toString()}`;
		const res = await fetch(url, {
			headers: {
				Accept: 'application/json',
				'User-Agent': USER_AGENT
			},
			signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
		});
		if (!res.ok) {
			const body = (await res.json().catch(() => undefined)) as XrpcErrorBody | undefined;
			throw new PublicXrpcError(res.status, body);
		}
		const data = (await res.json()) as T;
		return { data };
	}

	const lightweightAgent = {
		did: undefined as string | undefined,
		async resolveHandle(params: { handle: string }): Promise<{ data: { did: string } }> {
			const resolved = await resolveHandleToDid(params.handle, env, db);
			if (resolved) {
				return { data: { did: resolved } };
			}
			return xrpcGet<{ did: string }>('com.atproto.identity.resolveHandle', {
				handle: params.handle
			});
		},
		com: {
			atproto: {
				repo: {
					getRecord(params: { repo: string; collection: string; rkey: string }) {
						return xrpcGet<{ uri: string; cid?: string; value: Record<string, unknown> }>(
							'com.atproto.repo.getRecord',
							params
						);
					},
					listRecords(params: {
						repo: string;
						collection: string;
						limit?: number;
						cursor?: string;
					}) {
						return xrpcGet<{
							records: Array<{ uri: string; cid: string; value: Record<string, unknown> }>;
							cursor?: string;
						}>('com.atproto.repo.listRecords', params);
					}
				}
			}
		}
	};

	return lightweightAgent as unknown as AtpAgent;
}

export async function getAgentForHandle(
	handleOrDid: string,
	env?: RuntimeEnv | Partial<Env>,
	db?: D1Database
): Promise<AtpAgent | null> {
	const pdsUrl = await resolvePdsEndpoint(handleOrDid, env, db);
	if (!pdsUrl) return null;
	return createPublicPdsAgent(pdsUrl, env, db);
}
