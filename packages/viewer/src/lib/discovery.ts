import { Redis } from "@upstash/redis";
import {
  CairnAgent,
  LEXICONS,
  parseAtUri,
  type CairnDefinition,
  type CairnRecord,
  type TokenDisplayRecord,
  type TokenRecord,
} from "@cairn-garden/sdk";
import { getAgentForHandle, resolveDidToHandle } from "./pds";
import {
  isMockMode,
  MOCK_COMMUNITY_TOKENS,
  resolveMockDidToHandle,
} from "./mock-data";
import { getMockCairnAgent } from "./mock-agent";

export interface CairnSummary {
  uri: string;
  did: string;
  handle: string;
  name: string;
  title: string;
  description?: string;
  tags?: string[];
  visibility: "public" | "unlisted";
  createdAt: string;
}

export interface ResolvedToken {
  uri: string;
  cid?: string;
  authorDid: string;
  authorHandle: string;
  value: TokenRecord["value"];
  status: "shown" | "pending" | "hidden";
  isOwnPending?: boolean;
}

export interface CairnTokensResult {
  visible: ResolvedToken[];
  pending: ResolvedToken[];
  shown: ResolvedToken[];
  hidden: ResolvedToken[];
  visibleCount: number;
}

const USER_AGENT = "cairn.garden/0.1";
const EXTERNAL_TIMEOUT_MS = 3000;
const SUMMARY_CACHE_TTL_SECONDS = 300; // 5 minutes
const INDEXED_SUMMARY_TTL_SECONDS = 86_400; // 24 hours
const RELAY_CACHE_TTL_SECONDS = 300; // 5 minutes

const SLINGSHOT_BASE = "https://slingshot.microcosm.blue";
const CONSTELLATION_BASE = "https://constellation.microcosm.blue";
const RELAY_BASE =
  process.env.ATPROTO_RELAY_URL || "https://relay1.us-east.bsky.network";

const PUBLIC_CAIRNS_KEY = "cairn:public";
const RELAY_REPOS_KEY = "cairn:relay:repos";

let _redis: Redis | null = null;

function getRedis(): Redis | null {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) {
    return null;
  }
  if (!_redis) {
    _redis = new Redis({ url, token });
  }
  return _redis;
}

interface MemoryDiscoveryStore {
  summaries: Map<string, { value: CairnSummary; expiresAt: number }>;
  publicUris: Set<string>;
  visitsByCairn: Map<string, Set<string>>;
  tokensByCairn: Map<string, Set<string>>;
  relayRepos: { dids: string[]; expiresAt: number } | null;
}

const globalForDiscovery = globalThis as unknown as {
  cairnDiscoveryStore?: MemoryDiscoveryStore;
};

function getMemoryStore(): MemoryDiscoveryStore {
  if (!globalForDiscovery.cairnDiscoveryStore) {
    globalForDiscovery.cairnDiscoveryStore = {
      summaries: new Map(),
      publicUris: new Set(),
      visitsByCairn: new Map(),
      tokensByCairn: new Map(),
      relayRepos: null,
    };
  }
  return globalForDiscovery.cairnDiscoveryStore;
}

function summaryKey(uri: string): string {
  return `cairn:summary:${uri}`;
}

function visitsKey(cairnUri: string): string {
  return `cairn:visits:${cairnUri}`;
}

function tokensKey(cairnUri: string): string {
  return `cairn:tokens:${cairnUri}`;
}

async function fetchJsonWithTimeout<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS),
    });
    if (!res.ok) {
      return null;
    }
    return (await res.json()) as T;
  } catch {
    return null;
  }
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
    visibility: value.visibility === "unlisted" ? "unlisted" : "public",
    createdAt: value.createdAt,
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

  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    () => worker()
  );
  await Promise.all(workers);
  return results;
}

// --- Write / Index Helpers ---

export async function indexCairn(
  record: CairnRecord,
  creatorHandle: string
): Promise<void> {
  let did: string;
  try {
    const parsed = parseAtUri(record.uri);
    did = parsed.repo;
  } catch {
    return;
  }

  const summary = toCairnSummary(
    record.uri,
    did,
    creatorHandle || did,
    record.value
  );

  const mem = getMemoryStore();
  mem.summaries.set(record.uri, {
    value: summary,
    expiresAt: Date.now() + INDEXED_SUMMARY_TTL_SECONDS * 1000,
  });
  if (summary.visibility === "unlisted") {
    mem.publicUris.delete(record.uri);
  } else {
    mem.publicUris.add(record.uri);
  }

  const redis = getRedis();
  if (!redis) return;

  try {
    await Promise.all([
      redis.set(summaryKey(record.uri), summary, {
        ex: INDEXED_SUMMARY_TTL_SECONDS,
      }),
      summary.visibility === "unlisted"
        ? redis.srem(PUBLIC_CAIRNS_KEY, record.uri)
        : redis.sadd(PUBLIC_CAIRNS_KEY, record.uri),
    ]);
  } catch (error) {
    console.error("Failed to index cairn in Redis:", error);
  }
}

export async function removeIndexedCairn(cairnUri: string): Promise<void> {
  const mem = getMemoryStore();
  mem.summaries.delete(cairnUri);
  mem.publicUris.delete(cairnUri);
  mem.visitsByCairn.delete(cairnUri);
  mem.tokensByCairn.delete(cairnUri);

  const redis = getRedis();
  if (!redis) return;

  try {
    await Promise.all([
      redis.del(summaryKey(cairnUri)),
      redis.srem(PUBLIC_CAIRNS_KEY, cairnUri),
    ]);
  } catch (error) {
    console.error("Failed to remove indexed cairn from Redis:", error);
  }
}

export async function indexVisit(
  cairnUri: string,
  visitUri: string
): Promise<void> {
  if (!cairnUri || !visitUri) return;

  const mem = getMemoryStore();
  let set = mem.visitsByCairn.get(cairnUri);
  if (!set) {
    set = new Set();
    mem.visitsByCairn.set(cairnUri, set);
  }
  set.add(visitUri);

  const redis = getRedis();
  if (!redis) return;

  try {
    await redis.sadd(visitsKey(cairnUri), visitUri);
  } catch (error) {
    console.error("Failed to index visit in Redis:", error);
  }
}

export async function indexToken(
  cairnUri: string,
  tokenUri: string
): Promise<void> {
  if (!cairnUri || !tokenUri) return;

  const mem = getMemoryStore();
  let set = mem.tokensByCairn.get(cairnUri);
  if (!set) {
    set = new Set();
    mem.tokensByCairn.set(cairnUri, set);
  }
  set.add(tokenUri);

  const redis = getRedis();
  if (!redis) return;

  try {
    await redis.sadd(tokensKey(cairnUri), tokenUri);
  } catch (error) {
    console.error("Failed to index token in Redis:", error);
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
  if (!data?.value) {
    return null;
  }
  return {
    uri: data.uri || `at://${repo}/${collection}/${rkey}`,
    cid: data.cid,
    value: data.value,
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
      limit: "100",
    });
    if (cursor) {
      params.set("cursor", cursor);
    }

    const url = `${CONSTELLATION_BASE}/xrpc/blue.microcosm.links.getBacklinks?${params.toString()}`;
    const data = await fetchJsonWithTimeout<ConstellationBacklinksResponse>(url);
    if (!data) {
      break;
    }

    if (typeof data.total === "number" && data.total > total) {
      total = data.total;
    }

    const items = data.linking_records ?? data.records ?? [];
    for (const item of items) {
      if (item.did && item.collection && item.rkey) {
        uris.push(`at://${item.did}/${item.collection}/${item.rkey}`);
      }
    }

    if (!data.cursor || items.length === 0) {
      break;
    }
    cursor = data.cursor;
  }

  return { uris, total: Math.max(total, uris.length) };
}

interface RelayReposResponse {
  repos?: Array<{ did: string }>;
  cursor?: string;
}

async function listRelayCairnRepoDids(): Promise<string[]> {
  const mem = getMemoryStore();
  if (mem.relayRepos && mem.relayRepos.expiresAt > Date.now()) {
    return mem.relayRepos.dids;
  }

  const redis = getRedis();
  if (redis) {
    try {
      const cached = await redis.get<string[]>(RELAY_REPOS_KEY);
      if (Array.isArray(cached)) {
        mem.relayRepos = {
          dids: cached,
          expiresAt: Date.now() + RELAY_CACHE_TTL_SECONDS * 1000,
        };
        return cached;
      }
    } catch {
      // fall through to network fetch
    }
  }

  const url =
    `${RELAY_BASE}/xrpc/com.atproto.sync.listReposByCollection` +
    `?collection=${encodeURIComponent(LEXICONS.definition)}&limit=100`;
  const data = await fetchJsonWithTimeout<RelayReposResponse>(url);
  const dids = (data?.repos ?? [])
    .map((r) => r.did)
    .filter((d): d is string => typeof d === "string" && d.startsWith("did:"));

  mem.relayRepos = {
    dids,
    expiresAt: Date.now() + RELAY_CACHE_TTL_SECONDS * 1000,
  };

  if (redis && dids.length > 0) {
    try {
      await redis.set(RELAY_REPOS_KEY, dids, { ex: RELAY_CACHE_TTL_SECONDS });
    } catch {
      // ignore cache write failure
    }
  }

  return dids;
}

// --- Public Resolution & Discovery API ---

export async function resolveCairnSummary(
  uri: string
): Promise<CairnSummary | null> {
  if (!uri) return null;

  let parsed: ReturnType<typeof parseAtUri>;
  try {
    parsed = parseAtUri(uri);
  } catch {
    return null;
  }

  if (parsed.isSpace || parsed.collection !== LEXICONS.definition) {
    return null;
  }

  if (isMockMode()) {
    const mockAgent = getMockCairnAgent();
    const record = await mockAgent.getCairnByUri(uri);
    if (!record) return null;
    const handle = resolveMockDidToHandle(parsed.repo) ?? parsed.repo;
    return toCairnSummary(record.uri, parsed.repo, handle, record.value);
  }

  // 1. Check in-memory short cache
  const mem = getMemoryStore();
  const memEntry = mem.summaries.get(uri);
  if (memEntry && memEntry.expiresAt > Date.now()) {
    return memEntry.value;
  }

  // 2. Check Redis summary cache
  const redis = getRedis();
  if (redis) {
    try {
      const cached = await redis.get<CairnSummary>(summaryKey(uri));
      if (cached && cached.uri && cached.name && cached.title) {
        mem.summaries.set(uri, {
          value: cached,
          expiresAt: Date.now() + SUMMARY_CACHE_TTL_SECONDS * 1000,
        });
        return cached;
      }
    } catch {
      // continue to network lookup
    }
  }

  // 3. Try Slingshot
  let value: CairnDefinition | null = null;
  const slingshot = await fetchRecordViaSlingshot<CairnDefinition>(
    parsed.repo,
    parsed.collection,
    parsed.rkey
  );
  if (slingshot?.value?.name && slingshot.value.title) {
    value = slingshot.value;
  }

  // 4. Fallback to direct PDS getRecord
  if (!value) {
    try {
      const agent = await getAgentForHandle(parsed.repo);
      if (agent) {
        const cairnAgent = new CairnAgent({ agent });
        const record = await cairnAgent.getCairnByUri(uri);
        if (record?.value?.name && record.value.title) {
          value = record.value;
        }
      }
    } catch {
      // ignore direct PDS failure
    }
  }

  if (!value) {
    return null;
  }

  const verifiedHandle = (await resolveDidToHandle(parsed.repo)) ?? parsed.repo;
  const summary = toCairnSummary(uri, parsed.repo, verifiedHandle, value);

  mem.summaries.set(uri, {
    value: summary,
    expiresAt: Date.now() + SUMMARY_CACHE_TTL_SECONDS * 1000,
  });

  if (redis) {
    try {
      await redis.set(summaryKey(uri), summary, {
        ex: SUMMARY_CACHE_TTL_SECONDS,
      });
    } catch {
      // ignore cache write failure
    }
  }

  return summary;
}

export async function listDiscoverableCairns(
  limit = 50
): Promise<CairnSummary[]> {
  if (isMockMode()) {
    const mockAgent = getMockCairnAgent();
    const all = mockAgent.listAllCairns();
    const summaries: CairnSummary[] = [];

    for (const record of all) {
      if (record.value.visibility === "unlisted") continue;
      let did = "";
      try {
        did = parseAtUri(record.uri).repo;
      } catch {
        continue;
      }
      const handle = resolveMockDidToHandle(did) ?? did;
      summaries.push(toCairnSummary(record.uri, did, handle, record.value));
    }

    summaries.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    return summaries.slice(0, limit);
  }

  const byUri = new Map<string, CairnSummary>();

  // 1. Collect URIs indexed in Redis / memory
  const candidateUris = new Set<string>(getMemoryStore().publicUris);
  const redis = getRedis();
  if (redis) {
    try {
      const redisUris = await redis.smembers<string[]>(PUBLIC_CAIRNS_KEY);
      if (Array.isArray(redisUris)) {
        for (const u of redisUris) {
          if (typeof u === "string") candidateUris.add(u);
        }
      }
    } catch (error) {
      console.error("Failed to read public cairns set from Redis:", error);
    }
  }

  // Resolve indexed URIs in parallel
  const indexedSummaries = await mapWithConcurrency(
    Array.from(candidateUris),
    8,
    (uri) => resolveCairnSummary(uri)
  );
  for (const s of indexedSummaries) {
    if (s && s.visibility !== "unlisted") {
      byUri.set(s.uri, s);
    }
  }

  // 2. Backfill from ATProto relay listReposByCollection (5-min cached)
  const relayDids = await listRelayCairnRepoDids();
  const cappedDids = relayDids.slice(0, 25);

  await mapWithConcurrency(cappedDids, 6, async (did) => {
    try {
      const [agent, verifiedHandle] = await Promise.all([
        getAgentForHandle(did),
        resolveDidToHandle(did),
      ]);
      if (!agent) return;
      const cairnAgent = new CairnAgent({ agent });
      const { records } = await cairnAgent.listCairns(did, { limit: 20 });
      const handle = verifiedHandle ?? did;

      for (const record of records) {
        if (record.value.visibility === "unlisted") continue;
        if (byUri.has(record.uri)) continue;

        const summary = toCairnSummary(record.uri, did, handle, record.value);
        byUri.set(record.uri, summary);

        // Cache summary for subsequent fast lookups
        getMemoryStore().summaries.set(record.uri, {
          value: summary,
          expiresAt: Date.now() + SUMMARY_CACHE_TTL_SECONDS * 1000,
        });
        if (redis) {
          redis
            .set(summaryKey(record.uri), summary, {
              ex: SUMMARY_CACHE_TTL_SECONDS,
            })
            .catch(() => {});
        }
      }
    } catch {
      // ignore individual PDS errors
    }
  });

  const results = Array.from(byUri.values()).filter(
    (s) => s.visibility !== "unlisted"
  );
  results.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  return results.slice(0, limit);
}

async function resolveTokenRecord(
  tokenUri: string
): Promise<{
  uri: string;
  cid?: string;
  authorDid: string;
  value: TokenRecord["value"];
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

  // Try Slingshot first
  const slingshot = await fetchRecordViaSlingshot<TokenRecord["value"]>(
    parsed.repo,
    parsed.collection,
    parsed.rkey
  );
  if (slingshot?.value) {
    return {
      uri: tokenUri,
      cid: slingshot.cid,
      authorDid: parsed.repo,
      value: slingshot.value,
    };
  }

  // Fallback to direct PDS
  try {
    const agent = await getAgentForHandle(parsed.repo);
    if (!agent) return null;
    const response = await agent.com.atproto.repo.getRecord({
      repo: parsed.repo,
      collection: parsed.collection,
      rkey: parsed.rkey,
    });
    return {
      uri: tokenUri,
      cid: response.data.cid,
      authorDid: parsed.repo,
      value: response.data.value as unknown as TokenRecord["value"],
    };
  } catch {
    return null;
  }
}

export async function getCairnTokens(
  cairnUri: string,
  creatorDid: string,
  moderationMode: "review" | "open",
  viewerDid?: string | null
): Promise<CairnTokensResult> {
  const rawTokens: Array<{
    uri: string;
    cid?: string;
    authorDid: string;
    value: TokenRecord["value"];
  }> = [];
  let displayRecords: TokenDisplayRecord[] = [];

  if (isMockMode()) {
    const mockAgent = getMockCairnAgent();
    const seen = new Set<string>();
    for (const token of mockAgent.listTokensForCairn(cairnUri)) {
      if (seen.has(token.uri)) continue;
      seen.add(token.uri);
      let authorDid = "";
      try {
        authorDid = parseAtUri(token.uri).repo;
      } catch {
        continue;
      }
      rawTokens.push({
        uri: token.uri,
        cid: token.cid,
        authorDid,
        value: token.value,
      });
    }
    displayRecords = await mockAgent.listTokenDisplays(creatorDid, cairnUri);
  } else {
    // Gather token URIs from Redis + memory + Constellation backlinks
    const uriSet = new Set<string>(
      getMemoryStore().tokensByCairn.get(cairnUri) ?? []
    );

    const redis = getRedis();
    const [redisUris, backlinks, displays] = await Promise.all([
      redis
        ? redis
            .smembers<string[]>(tokensKey(cairnUri))
            .catch(() => [] as string[])
        : Promise.resolve([] as string[]),
      fetchConstellationBacklinks(cairnUri, `${LEXICONS.token}:cairn`),
      (async (): Promise<TokenDisplayRecord[]> => {
        try {
          const creatorAgent = await getAgentForHandle(creatorDid);
          if (!creatorAgent) return [];
          const cairnAgent = new CairnAgent({ agent: creatorAgent });
          return await cairnAgent.listTokenDisplays(creatorDid, cairnUri);
        } catch {
          return [];
        }
      })(),
    ]);

    if (Array.isArray(redisUris)) {
      for (const u of redisUris) {
        if (typeof u === "string") uriSet.add(u);
      }
    }
    for (const u of backlinks.uris) {
      uriSet.add(u);
    }
    displayRecords = displays;

    const resolved = await mapWithConcurrency(
      Array.from(uriSet),
      10,
      (tokenUri) => resolveTokenRecord(tokenUri)
    );
    for (const item of resolved) {
      if (item && item.value.cairn === cairnUri) {
        rawTokens.push(item);
      }
    }
  }

  // Sort newest first
  rawTokens.sort(
    (a, b) =>
      new Date(b.value.createdAt).getTime() -
      new Date(a.value.createdAt).getTime()
  );

  // Map creator's display decisions by token URI
  const displayMap = new Map<string, "shown" | "hidden">();
  for (const record of displayRecords) {
    if (record.value.cairn === cairnUri && record.value.token) {
      displayMap.set(record.value.token, record.value.status);
    }
  }

  // Resolve unique author handles in parallel
  const uniqueAuthors = Array.from(new Set(rawTokens.map((t) => t.authorDid)));
  const authorHandles = new Map<string, string>();
  await mapWithConcurrency(uniqueAuthors, 10, async (did) => {
    const handle = isMockMode()
      ? (resolveMockDidToHandle(did) ?? did)
      : ((await resolveDidToHandle(did)) ?? did);
    authorHandles.set(did, handle);
  });

  const visible: ResolvedToken[] = [];
  const pending: ResolvedToken[] = [];
  const shown: ResolvedToken[] = [];
  const hidden: ResolvedToken[] = [];

  for (const token of rawTokens) {
    const decision = displayMap.get(token.uri);
    const authorHandle = authorHandles.get(token.authorDid) ?? token.authorDid;

    let status: "shown" | "pending" | "hidden";
    if (decision === "shown") {
      status = "shown";
    } else if (decision === "hidden") {
      status = "hidden";
    } else {
      status = moderationMode === "open" ? "shown" : "pending";
    }

    const resolvedToken: ResolvedToken = {
      uri: token.uri,
      cid: token.cid,
      authorDid: token.authorDid,
      authorHandle,
      value: token.value,
      status,
    };

    if (status === "shown") {
      shown.push(resolvedToken);
      visible.push(resolvedToken);
    } else if (status === "hidden") {
      hidden.push(resolvedToken);
    } else {
      pending.push(resolvedToken);
      if (viewerDid && token.authorDid === viewerDid) {
        visible.push({ ...resolvedToken, isOwnPending: true });
      }
    }
  }

  return {
    visible,
    pending,
    shown,
    hidden,
    visibleCount: shown.length,
  };
}

export async function getCairnVisitCount(cairnUri: string): Promise<number> {
  if (!cairnUri) return 0;

  if (isMockMode()) {
    const mockAgent = getMockCairnAgent();
    const visitUris = new Set<string>();
    for (const v of mockAgent.listVisitsForCairn(cairnUri)) {
      visitUris.add(v.uri);
    }
    for (const t of MOCK_COMMUNITY_TOKENS) {
      if (t.value.cairn === cairnUri && t.value.visit) {
        visitUris.add(t.value.visit);
      }
    }
    return visitUris.size;
  }

  const uriSet = new Set<string>(
    getMemoryStore().visitsByCairn.get(cairnUri) ?? []
  );

  const redis = getRedis();
  const [redisUris, backlinks] = await Promise.all([
    redis
      ? redis
          .smembers<string[]>(visitsKey(cairnUri))
          .catch(() => [] as string[])
      : Promise.resolve([] as string[]),
    fetchConstellationBacklinks(cairnUri, `${LEXICONS.visit}:cairn`),
  ]);

  if (Array.isArray(redisUris)) {
    for (const u of redisUris) {
      if (typeof u === "string") uriSet.add(u);
    }
  }
  for (const u of backlinks.uris) {
    uriSet.add(u);
  }

  return Math.max(uriSet.size, backlinks.total);
}

export async function getPendingTokenCount(
  cairnUri: string,
  creatorDid: string,
  moderationMode: "review" | "open"
): Promise<number> {
  if (moderationMode === "open") {
    return 0;
  }
  const result = await getCairnTokens(cairnUri, creatorDid, moderationMode);
  return result.pending.length;
}
