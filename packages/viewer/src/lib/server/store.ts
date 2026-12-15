import type { D1Database } from '@cloudflare/workers-types';

export interface StoredShortCode {
	code: string;
	cairnUri: string;
	creatorDid: string;
	creatorHandle: string;
	cairnName: string;
	createdAt: string;
}

export interface StoredCairnSummary {
	uri: string;
	did: string;
	handle: string;
	name: string;
	title: string;
	description?: string;
	tags?: string[];
	visibility: 'public' | 'unlisted' | 'private';
	createdAt: string;
	updatedAt: string;
}

export interface StoredBlockedItem {
	id: string;
	type: 'cairn' | 'creator';
	target: string;
	reason: string;
	reportedBy?: string;
	blockedAt: string;
	blockedBy: string;
}

export type ReportStatus = 'open' | 'resolved' | 'dismissed';

export interface StoredReport {
	id: string;
	targetType: 'cairn' | 'creator' | 'token';
	target: string;
	reason: string;
	details?: string;
	reporterDid?: string;
	status: ReportStatus;
	createdAt: string;
	resolvedAt?: string;
	resolvedBy?: string;
}

export interface CairnStore {
	// Generic KV + atomic locks
	kvGet<T = unknown>(key: string): Promise<T | undefined>;
	kvSet(key: string, value: unknown, ttlSeconds?: number): Promise<void>;
	kvDel(key: string): Promise<void>;
	acquireLock(name: string, ttlSeconds: number): Promise<string | null>;
	releaseLock(name: string, token: string): Promise<void>;

	// Short codes
	getShortCode(code: string): Promise<StoredShortCode | null>;
	getShortCodeByUri(cairnUri: string): Promise<StoredShortCode | null>;
	putShortCode(row: StoredShortCode): Promise<void>;
	deleteShortCode(code: string): Promise<void>;
	deleteShortCodeByUri(cairnUri: string): Promise<void>;

	// Discovery
	upsertCairnSummary(row: StoredCairnSummary): Promise<void>;
	deleteCairnSummary(uri: string): Promise<void>;
	getCairnSummary(uri: string): Promise<StoredCairnSummary | null>;
	listPublicCairnSummaries(limit?: number): Promise<StoredCairnSummary[]>;
	addDiscoveryToken(tokenUri: string, cairnUri: string): Promise<void>;
	listDiscoveryTokenUris(cairnUri: string): Promise<string[]>;
	addDiscoveryVisit(visitUri: string, cairnUri: string): Promise<void>;
	listDiscoveryVisitUris(cairnUri: string): Promise<string[]>;

	// Passive view counts
	recordViewDedup(hash: string, ttlSeconds: number): Promise<boolean>;
	incrementViewCount(cairnUri: string): Promise<number>;
	getViewCount(cairnUri: string): Promise<number>;

	// Blocklist & reports
	isTargetBlocked(targets: string[]): Promise<boolean>;
	listBlockedItems(): Promise<StoredBlockedItem[]>;
	insertBlockedItem(item: StoredBlockedItem): Promise<StoredBlockedItem>;
	deleteBlockedItem(id: string): Promise<boolean>;
	insertReport(report: StoredReport): Promise<StoredReport>;
	listReports(status?: ReportStatus): Promise<StoredReport[]>;
	updateReportStatus(
		id: string,
		adminDid: string,
		status: ReportStatus
	): Promise<StoredReport | null>;
}

function lockKey(name: string): string {
	return `oauth:lock:${name}`;
}

function randomToken(): string {
	const bytes = new Uint8Array(16);
	crypto.getRandomValues(bytes);
	return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

// --- D1-backed Store ---

class D1CairnStore implements CairnStore {
	constructor(private readonly db: D1Database) {}

	async kvGet<T = unknown>(key: string): Promise<T | undefined> {
		const now = Math.floor(Date.now() / 1000);
		const row = await this.db
			.prepare('SELECT value, expires_at FROM kv_store WHERE key = ?')
			.bind(key)
			.first<{ value: string; expires_at: number | null }>();

		if (!row) return undefined;
		if (row.expires_at !== null && row.expires_at <= now) {
			await this.db.prepare('DELETE FROM kv_store WHERE key = ?').bind(key).run();
			return undefined;
		}
		try {
			return JSON.parse(row.value) as T;
		} catch {
			return row.value as unknown as T;
		}
	}

	async kvSet(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
		const expiresAt =
			ttlSeconds !== undefined ? Math.floor(Date.now() / 1000) + ttlSeconds : null;
		const serialized = JSON.stringify(value);
		await this.db
			.prepare(
				'INSERT OR REPLACE INTO kv_store (key, value, expires_at) VALUES (?, ?, ?)'
			)
			.bind(key, serialized, expiresAt)
			.run();
	}

	async kvDel(key: string): Promise<void> {
		await this.db.prepare('DELETE FROM kv_store WHERE key = ?').bind(key).run();
	}

	async acquireLock(name: string, ttlSeconds: number): Promise<string | null> {
		const key = lockKey(name);
		const now = Math.floor(Date.now() / 1000);
		const expiresAt = now + ttlSeconds;
		const token = randomToken();

		// Clean up expired lock if present, then attempt atomic insert
		const [, insertRes] = await this.db.batch([
			this.db
				.prepare(
					'DELETE FROM kv_store WHERE key = ? AND expires_at IS NOT NULL AND expires_at <= ?'
				)
				.bind(key, now),
			this.db
				.prepare(
					'INSERT OR IGNORE INTO kv_store (key, value, expires_at) VALUES (?, ?, ?)'
				)
				.bind(key, token, expiresAt)
		]);

		const changes = insertRes?.meta?.changes ?? 0;
		return changes > 0 ? token : null;
	}

	async releaseLock(name: string, token: string): Promise<void> {
		const key = lockKey(name);
		await this.db
			.prepare('DELETE FROM kv_store WHERE key = ? AND value = ?')
			.bind(key, token)
			.run();
	}

	async getShortCode(code: string): Promise<StoredShortCode | null> {
		const row = await this.db
			.prepare(
				'SELECT code, cairn_uri, creator_did, creator_handle, cairn_name, created_at FROM short_codes WHERE code = ?'
			)
			.bind(code)
			.first<{
				code: string;
				cairn_uri: string;
				creator_did: string;
				creator_handle: string;
				cairn_name: string;
				created_at: string;
			}>();
		if (!row) return null;
		return {
			code: row.code,
			cairnUri: row.cairn_uri,
			creatorDid: row.creator_did,
			creatorHandle: row.creator_handle,
			cairnName: row.cairn_name,
			createdAt: row.created_at
		};
	}

	async getShortCodeByUri(cairnUri: string): Promise<StoredShortCode | null> {
		const row = await this.db
			.prepare(
				'SELECT code, cairn_uri, creator_did, creator_handle, cairn_name, created_at FROM short_codes WHERE cairn_uri = ?'
			)
			.bind(cairnUri)
			.first<{
				code: string;
				cairn_uri: string;
				creator_did: string;
				creator_handle: string;
				cairn_name: string;
				created_at: string;
			}>();
		if (!row) return null;
		return {
			code: row.code,
			cairnUri: row.cairn_uri,
			creatorDid: row.creator_did,
			creatorHandle: row.creator_handle,
			cairnName: row.cairn_name,
			createdAt: row.created_at
		};
	}

	async putShortCode(row: StoredShortCode): Promise<void> {
		await this.db
			.prepare(
				`INSERT OR REPLACE INTO short_codes
				 (code, cairn_uri, creator_did, creator_handle, cairn_name, created_at)
				 VALUES (?, ?, ?, ?, ?, ?)`
			)
			.bind(
				row.code,
				row.cairnUri,
				row.creatorDid,
				row.creatorHandle,
				row.cairnName,
				row.createdAt
			)
			.run();
	}

	async deleteShortCode(code: string): Promise<void> {
		await this.db.prepare('DELETE FROM short_codes WHERE code = ?').bind(code).run();
	}

	async deleteShortCodeByUri(cairnUri: string): Promise<void> {
		await this.db
			.prepare('DELETE FROM short_codes WHERE cairn_uri = ?')
			.bind(cairnUri)
			.run();
	}

	async upsertCairnSummary(row: StoredCairnSummary): Promise<void> {
		await this.db
			.prepare(
				`INSERT OR REPLACE INTO discovery_cairns
				 (uri, did, handle, name, title, description, tags_json, visibility, created_at, updated_at)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
			)
			.bind(
				row.uri,
				row.did,
				row.handle,
				row.name,
				row.title,
				row.description ?? null,
				row.tags ? JSON.stringify(row.tags) : null,
				row.visibility,
				row.createdAt,
				row.updatedAt
			)
			.run();
	}

	async deleteCairnSummary(uri: string): Promise<void> {
		await this.db.batch([
			this.db.prepare('DELETE FROM discovery_cairns WHERE uri = ?').bind(uri),
			this.db.prepare('DELETE FROM discovery_tokens WHERE cairn_uri = ?').bind(uri),
			this.db.prepare('DELETE FROM discovery_visits WHERE cairn_uri = ?').bind(uri)
		]);
	}

	async getCairnSummary(uri: string): Promise<StoredCairnSummary | null> {
		const row = await this.db
			.prepare(
				`SELECT uri, did, handle, name, title, description, tags_json, visibility, created_at, updated_at
				 FROM discovery_cairns WHERE uri = ?`
			)
			.bind(uri)
			.first<{
				uri: string;
				did: string;
				handle: string;
				name: string;
				title: string;
				description: string | null;
				tags_json: string | null;
				visibility: string;
				created_at: string;
				updated_at: string;
			}>();
		if (!row) return null;
		return mapCairnSummaryRow(row);
	}

	async listPublicCairnSummaries(limit = 50): Promise<StoredCairnSummary[]> {
		const { results } = await this.db
			.prepare(
				`SELECT uri, did, handle, name, title, description, tags_json, visibility, created_at, updated_at
				 FROM discovery_cairns
				 WHERE visibility = 'public'
				 ORDER BY created_at DESC
				 LIMIT ?`
			)
			.bind(limit)
			.all<{
				uri: string;
				did: string;
				handle: string;
				name: string;
				title: string;
				description: string | null;
				tags_json: string | null;
				visibility: string;
				created_at: string;
				updated_at: string;
			}>();
		return (results ?? []).map(mapCairnSummaryRow);
	}

	async addDiscoveryToken(tokenUri: string, cairnUri: string): Promise<void> {
		await this.db
			.prepare(
				'INSERT OR IGNORE INTO discovery_tokens (token_uri, cairn_uri, indexed_at) VALUES (?, ?, ?)'
			)
			.bind(tokenUri, cairnUri, new Date().toISOString())
			.run();
	}

	async listDiscoveryTokenUris(cairnUri: string): Promise<string[]> {
		const { results } = await this.db
			.prepare(
				'SELECT token_uri FROM discovery_tokens WHERE cairn_uri = ? ORDER BY indexed_at DESC'
			)
			.bind(cairnUri)
			.all<{ token_uri: string }>();
		return (results ?? []).map((r) => r.token_uri);
	}

	async addDiscoveryVisit(visitUri: string, cairnUri: string): Promise<void> {
		await this.db
			.prepare(
				'INSERT OR IGNORE INTO discovery_visits (visit_uri, cairn_uri, indexed_at) VALUES (?, ?, ?)'
			)
			.bind(visitUri, cairnUri, new Date().toISOString())
			.run();
	}

	async listDiscoveryVisitUris(cairnUri: string): Promise<string[]> {
		const { results } = await this.db
			.prepare('SELECT visit_uri FROM discovery_visits WHERE cairn_uri = ?')
			.bind(cairnUri)
			.all<{ visit_uri: string }>();
		return (results ?? []).map((r) => r.visit_uri);
	}

	async recordViewDedup(hash: string, ttlSeconds: number): Promise<boolean> {
		const now = Math.floor(Date.now() / 1000);
		const expiresAt = now + ttlSeconds;

		const [, insertRes] = await this.db.batch([
			this.db
				.prepare('DELETE FROM view_dedup WHERE hash = ? AND expires_at <= ?')
				.bind(hash, now),
			this.db
				.prepare('INSERT OR IGNORE INTO view_dedup (hash, expires_at) VALUES (?, ?)')
				.bind(hash, expiresAt)
		]);

		return (insertRes?.meta?.changes ?? 0) > 0;
	}

	async incrementViewCount(cairnUri: string): Promise<number> {
		const row = await this.db
			.prepare(
				`INSERT INTO view_counts (cairn_uri, count) VALUES (?, 1)
				 ON CONFLICT(cairn_uri) DO UPDATE SET count = count + 1
				 RETURNING count`
			)
			.bind(cairnUri)
			.first<{ count: number }>();
		return row?.count ?? 1;
	}

	async getViewCount(cairnUri: string): Promise<number> {
		const row = await this.db
			.prepare('SELECT count FROM view_counts WHERE cairn_uri = ?')
			.bind(cairnUri)
			.first<{ count: number }>();
		return row?.count ?? 0;
	}

	async isTargetBlocked(targets: string[]): Promise<boolean> {
		const cleaned = targets.filter(Boolean);
		if (cleaned.length === 0) return false;
		const placeholders = cleaned.map(() => '?').join(', ');
		const row = await this.db
			.prepare(`SELECT 1 AS found FROM blocked_items WHERE target IN (${placeholders}) LIMIT 1`)
			.bind(...cleaned)
			.first<{ found: number }>();
		return Boolean(row?.found);
	}

	async listBlockedItems(): Promise<StoredBlockedItem[]> {
		const { results } = await this.db
			.prepare(
				'SELECT id, type, target, reason, reported_by, blocked_at, blocked_by FROM blocked_items ORDER BY blocked_at DESC'
			)
			.all<{
				id: string;
				type: string;
				target: string;
				reason: string;
				reported_by: string | null;
				blocked_at: string;
				blocked_by: string;
			}>();
		return (results ?? []).map((r) => ({
			id: r.id,
			type: r.type === 'creator' ? 'creator' : 'cairn',
			target: r.target,
			reason: r.reason,
			reportedBy: r.reported_by ?? undefined,
			blockedAt: r.blocked_at,
			blockedBy: r.blocked_by
		}));
	}

	async insertBlockedItem(item: StoredBlockedItem): Promise<StoredBlockedItem> {
		await this.db
			.prepare(
				`INSERT OR REPLACE INTO blocked_items
				 (id, type, target, reason, reported_by, blocked_at, blocked_by)
				 VALUES (?, ?, ?, ?, ?, ?, ?)`
			)
			.bind(
				item.id,
				item.type,
				item.target,
				item.reason,
				item.reportedBy ?? null,
				item.blockedAt,
				item.blockedBy
			)
			.run();
		return item;
	}

	async deleteBlockedItem(id: string): Promise<boolean> {
		const res = await this.db
			.prepare('DELETE FROM blocked_items WHERE id = ? OR target = ?')
			.bind(id, id)
			.run();
		return (res.meta?.changes ?? 0) > 0;
	}

	async insertReport(report: StoredReport): Promise<StoredReport> {
		await this.db
			.prepare(
				`INSERT INTO reports
				 (id, target_type, target, reason, details, reporter_did, status, created_at, resolved_at, resolved_by)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
			)
			.bind(
				report.id,
				report.targetType,
				report.target,
				report.reason,
				report.details ?? null,
				report.reporterDid ?? null,
				report.status,
				report.createdAt,
				report.resolvedAt ?? null,
				report.resolvedBy ?? null
			)
			.run();
		return report;
	}

	async listReports(status?: ReportStatus): Promise<StoredReport[]> {
		const stmt = status
			? this.db
					.prepare(
						'SELECT id, target_type, target, reason, details, reporter_did, status, created_at, resolved_at, resolved_by FROM reports WHERE status = ? ORDER BY created_at DESC'
					)
					.bind(status)
			: this.db.prepare(
					'SELECT id, target_type, target, reason, details, reporter_did, status, created_at, resolved_at, resolved_by FROM reports ORDER BY created_at DESC'
				);
		const { results } = await stmt.all<{
			id: string;
			target_type: string;
			target: string;
			reason: string;
			details: string | null;
			reporter_did: string | null;
			status: string;
			created_at: string;
			resolved_at: string | null;
			resolved_by: string | null;
		}>();
		return (results ?? []).map(mapReportRow);
	}

	async updateReportStatus(
		id: string,
		adminDid: string,
		status: ReportStatus
	): Promise<StoredReport | null> {
		const resolvedAt = new Date().toISOString();
		const res = await this.db
			.prepare(
				'UPDATE reports SET status = ?, resolved_at = ?, resolved_by = ? WHERE id = ?'
			)
			.bind(status, resolvedAt, adminDid, id)
			.run();
		if ((res.meta?.changes ?? 0) === 0) return null;

		const row = await this.db
			.prepare(
				'SELECT id, target_type, target, reason, details, reporter_did, status, created_at, resolved_at, resolved_by FROM reports WHERE id = ?'
			)
			.bind(id)
			.first<{
				id: string;
				target_type: string;
				target: string;
				reason: string;
				details: string | null;
				reporter_did: string | null;
				status: string;
				created_at: string;
				resolved_at: string | null;
				resolved_by: string | null;
			}>();
		return row ? mapReportRow(row) : null;
	}
}

function mapCairnSummaryRow(row: {
	uri: string;
	did: string;
	handle: string;
	name: string;
	title: string;
	description: string | null;
	tags_json: string | null;
	visibility: string;
	created_at: string;
	updated_at: string;
}): StoredCairnSummary {
	let tags: string[] | undefined;
	if (row.tags_json) {
		try {
			const parsed = JSON.parse(row.tags_json);
			if (Array.isArray(parsed)) {
				tags = parsed.filter((t): t is string => typeof t === 'string');
			}
		} catch {
			// ignore malformed json
		}
	}
	const visibility =
		row.visibility === 'unlisted' || row.visibility === 'private'
			? row.visibility
			: 'public';
	return {
		uri: row.uri,
		did: row.did,
		handle: row.handle,
		name: row.name,
		title: row.title,
		description: row.description ?? undefined,
		tags,
		visibility,
		createdAt: row.created_at,
		updatedAt: row.updated_at
	};
}

function mapReportRow(row: {
	id: string;
	target_type: string;
	target: string;
	reason: string;
	details: string | null;
	reporter_did: string | null;
	status: string;
	created_at: string;
	resolved_at: string | null;
	resolved_by: string | null;
}): StoredReport {
	const targetType =
		row.target_type === 'creator' || row.target_type === 'token'
			? row.target_type
			: 'cairn';
	const status: ReportStatus =
		row.status === 'resolved' || row.status === 'dismissed' ? row.status : 'open';
	return {
		id: row.id,
		targetType,
		target: row.target,
		reason: row.reason,
		details: row.details ?? undefined,
		reporterDid: row.reporter_did ?? undefined,
		status,
		createdAt: row.created_at,
		resolvedAt: row.resolved_at ?? undefined,
		resolvedBy: row.resolved_by ?? undefined
	};
}

// --- In-memory fallback Store (Vitest / mock mode / no D1 binding) ---

interface MemoryState {
	kv: Map<string, { value: string; expiresAt: number | null }>;
	shortCodes: Map<string, StoredShortCode>;
	shortCodeByUri: Map<string, string>;
	discoveryCairns: Map<string, StoredCairnSummary>;
	discoveryTokens: Map<string, Set<string>>;
	discoveryVisits: Map<string, Set<string>>;
	viewDedup: Map<string, number>;
	viewCounts: Map<string, number>;
	blockedItems: Map<string, StoredBlockedItem>;
	reports: Map<string, StoredReport>;
}

const globalForStore = globalThis as unknown as {
	__cairnMemoryStoreState?: MemoryState;
};

function getMemoryState(): MemoryState {
	if (!globalForStore.__cairnMemoryStoreState) {
		globalForStore.__cairnMemoryStoreState = {
			kv: new Map(),
			shortCodes: new Map(),
			shortCodeByUri: new Map(),
			discoveryCairns: new Map(),
			discoveryTokens: new Map(),
			discoveryVisits: new Map(),
			viewDedup: new Map(),
			viewCounts: new Map(),
			blockedItems: new Map(),
			reports: new Map()
		};
	}
	return globalForStore.__cairnMemoryStoreState;
}

export function resetMemoryStore(): void {
	globalForStore.__cairnMemoryStoreState = undefined;
}

class MemoryCairnStore implements CairnStore {
	private get state(): MemoryState {
		return getMemoryState();
	}

	async kvGet<T = unknown>(key: string): Promise<T | undefined> {
		const entry = this.state.kv.get(key);
		if (!entry) return undefined;
		const now = Math.floor(Date.now() / 1000);
		if (entry.expiresAt !== null && entry.expiresAt <= now) {
			this.state.kv.delete(key);
			return undefined;
		}
		try {
			return JSON.parse(entry.value) as T;
		} catch {
			return entry.value as unknown as T;
		}
	}

	async kvSet(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
		const expiresAt =
			ttlSeconds !== undefined ? Math.floor(Date.now() / 1000) + ttlSeconds : null;
		this.state.kv.set(key, { value: JSON.stringify(value), expiresAt });
	}

	async kvDel(key: string): Promise<void> {
		this.state.kv.delete(key);
	}

	async acquireLock(name: string, ttlSeconds: number): Promise<string | null> {
		const key = lockKey(name);
		const now = Math.floor(Date.now() / 1000);
		const existing = this.state.kv.get(key);
		if (existing && (existing.expiresAt === null || existing.expiresAt > now)) {
			return null;
		}
		const token = randomToken();
		this.state.kv.set(key, { value: token, expiresAt: now + ttlSeconds });
		return token;
	}

	async releaseLock(name: string, token: string): Promise<void> {
		const key = lockKey(name);
		const existing = this.state.kv.get(key);
		if (existing && existing.value === token) {
			this.state.kv.delete(key);
		}
	}

	async getShortCode(code: string): Promise<StoredShortCode | null> {
		return this.state.shortCodes.get(code) ?? null;
	}

	async getShortCodeByUri(cairnUri: string): Promise<StoredShortCode | null> {
		const code = this.state.shortCodeByUri.get(cairnUri);
		if (!code) return null;
		return this.state.shortCodes.get(code) ?? null;
	}

	async putShortCode(row: StoredShortCode): Promise<void> {
		const existingCode = this.state.shortCodeByUri.get(row.cairnUri);
		if (existingCode && existingCode !== row.code) {
			this.state.shortCodes.delete(existingCode);
		}
		this.state.shortCodes.set(row.code, row);
		this.state.shortCodeByUri.set(row.cairnUri, row.code);
	}

	async deleteShortCode(code: string): Promise<void> {
		const existing = this.state.shortCodes.get(code);
		if (existing) {
			this.state.shortCodeByUri.delete(existing.cairnUri);
			this.state.shortCodes.delete(code);
		}
	}

	async deleteShortCodeByUri(cairnUri: string): Promise<void> {
		const code = this.state.shortCodeByUri.get(cairnUri);
		if (code) {
			this.state.shortCodes.delete(code);
			this.state.shortCodeByUri.delete(cairnUri);
		}
	}

	async upsertCairnSummary(row: StoredCairnSummary): Promise<void> {
		this.state.discoveryCairns.set(row.uri, row);
	}

	async deleteCairnSummary(uri: string): Promise<void> {
		this.state.discoveryCairns.delete(uri);
		this.state.discoveryTokens.delete(uri);
		this.state.discoveryVisits.delete(uri);
	}

	async getCairnSummary(uri: string): Promise<StoredCairnSummary | null> {
		return this.state.discoveryCairns.get(uri) ?? null;
	}

	async listPublicCairnSummaries(limit = 50): Promise<StoredCairnSummary[]> {
		const items = Array.from(this.state.discoveryCairns.values()).filter(
			(item) => item.visibility === 'public'
		);
		items.sort(
			(a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
		);
		return items.slice(0, limit);
	}

	async addDiscoveryToken(tokenUri: string, cairnUri: string): Promise<void> {
		let set = this.state.discoveryTokens.get(cairnUri);
		if (!set) {
			set = new Set();
			this.state.discoveryTokens.set(cairnUri, set);
		}
		set.add(tokenUri);
	}

	async listDiscoveryTokenUris(cairnUri: string): Promise<string[]> {
		return Array.from(this.state.discoveryTokens.get(cairnUri) ?? []);
	}

	async addDiscoveryVisit(visitUri: string, cairnUri: string): Promise<void> {
		let set = this.state.discoveryVisits.get(cairnUri);
		if (!set) {
			set = new Set();
			this.state.discoveryVisits.set(cairnUri, set);
		}
		set.add(visitUri);
	}

	async listDiscoveryVisitUris(cairnUri: string): Promise<string[]> {
		return Array.from(this.state.discoveryVisits.get(cairnUri) ?? []);
	}

	async recordViewDedup(hash: string, ttlSeconds: number): Promise<boolean> {
		const now = Math.floor(Date.now() / 1000);
		const existing = this.state.viewDedup.get(hash);
		if (existing !== undefined && existing > now) {
			return false;
		}
		this.state.viewDedup.set(hash, now + ttlSeconds);
		return true;
	}

	async incrementViewCount(cairnUri: string): Promise<number> {
		const next = (this.state.viewCounts.get(cairnUri) ?? 0) + 1;
		this.state.viewCounts.set(cairnUri, next);
		return next;
	}

	async getViewCount(cairnUri: string): Promise<number> {
		return this.state.viewCounts.get(cairnUri) ?? 0;
	}

	async isTargetBlocked(targets: string[]): Promise<boolean> {
		const set = new Set(targets.filter(Boolean));
		if (set.size === 0) return false;
		for (const item of this.state.blockedItems.values()) {
			if (set.has(item.target)) return true;
		}
		return false;
	}

	async listBlockedItems(): Promise<StoredBlockedItem[]> {
		return Array.from(this.state.blockedItems.values()).sort(
			(a, b) => new Date(b.blockedAt).getTime() - new Date(a.blockedAt).getTime()
		);
	}

	async insertBlockedItem(item: StoredBlockedItem): Promise<StoredBlockedItem> {
		// Enforce unique target like D1 schema
		for (const [id, existing] of this.state.blockedItems.entries()) {
			if (existing.target === item.target && id !== item.id) {
				this.state.blockedItems.delete(id);
			}
		}
		this.state.blockedItems.set(item.id, item);
		return item;
	}

	async deleteBlockedItem(id: string): Promise<boolean> {
		if (this.state.blockedItems.delete(id)) {
			return true;
		}
		for (const [key, item] of this.state.blockedItems.entries()) {
			if (item.target === id) {
				this.state.blockedItems.delete(key);
				return true;
			}
		}
		return false;
	}

	async insertReport(report: StoredReport): Promise<StoredReport> {
		this.state.reports.set(report.id, report);
		return report;
	}

	async listReports(status?: ReportStatus): Promise<StoredReport[]> {
		const items = Array.from(this.state.reports.values()).filter(
			(r) => !status || r.status === status
		);
		items.sort(
			(a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
		);
		return items;
	}

	async updateReportStatus(
		id: string,
		adminDid: string,
		status: ReportStatus
	): Promise<StoredReport | null> {
		const existing = this.state.reports.get(id);
		if (!existing) return null;
		const updated: StoredReport = {
			...existing,
			status,
			resolvedAt: new Date().toISOString(),
			resolvedBy: adminDid
		};
		this.state.reports.set(id, updated);
		return updated;
	}
}

const memoryStoreSingleton = new MemoryCairnStore();

/**
 * Get the storage backend: D1-backed when a D1Database binding is available,
 * or an in-memory `globalThis`-backed fallback for local dev / unit tests.
 */
export function getStore(db?: D1Database): CairnStore {
	if (db) {
		return new D1CairnStore(db);
	}
	return memoryStoreSingleton;
}
