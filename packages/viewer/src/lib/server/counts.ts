import type { D1Database } from '@cloudflare/workers-types';
import { getRuntimeEnv, type RuntimeEnv } from './env';
import { getStore } from './store';

const DEDUP_TTL_SECONDS = 86_400; // 24 hours

async function sha256Hex(input: string): Promise<string> {
	const data = new TextEncoder().encode(input);
	const digest = await crypto.subtle.digest('SHA-256', data);
	return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join(
		''
	);
}

/**
 * Record a privacy-preserving passive view for a cairn using Web Crypto SHA-256.
 * Deduplicates each viewer for 24 hours via `SHA256(salt + ":" + cairnUri + ":" + viewerKey)`
 * and increments the cairn's passive view counter only on new unique views.
 */
export async function recordPassiveView(
	cairnUri: string,
	viewerKey: string,
	env?: RuntimeEnv | Partial<Env>,
	db?: D1Database
): Promise<boolean> {
	if (!cairnUri || !viewerKey) return false;

	const resolved = getRuntimeEnv(env);
	const salt = resolved.VIEW_COUNT_SALT || 'cairn-default-view-salt';
	const hash = await sha256Hex(`${salt}:${cairnUri}:${viewerKey}`);
	const store = getStore(db);

	try {
		const isNew = await store.recordViewDedup(hash, DEDUP_TTL_SECONDS);
		if (isNew) {
			await store.incrementViewCount(cairnUri);
		}
		return isNew;
	} catch (error) {
		console.error('Failed to record passive view:', error);
		return false;
	}
}

/**
 * Get the creator-only passive view count for a cairn.
 */
export async function getPassiveViewCount(
	cairnUri: string,
	db?: D1Database
): Promise<number> {
	if (!cairnUri) return 0;

	try {
		return await getStore(db).getViewCount(cairnUri);
	} catch (error) {
		console.error('Failed to read passive view count:', error);
		return 0;
	}
}
