import { getRuntimeEnv, type RuntimeEnv } from './env';
import { isMockMode, MOCK_USER } from './mock-data';
import { resolveDidToHandle } from './pds';

/**
 * Raiser allowlist & admin DID configuration.
 *
 * Any ATProto account can sign in to visit cairns, leave tokens, and carry charms.
 * This allowlist only gates who can raise new cairns; admin DIDs gate `/admin`.
 */
const ALLOWED_DIDS: string[] = [];

const ALLOWED_HANDLES: string[] = ['gwynnie.gay'];

const FOUNDER_ADMIN_DIDS: string[] = [];

function parseCsvSet(raw: string | undefined, normalizeLower = false): Set<string> {
	if (!raw) return new Set();
	return new Set(
		raw
			.split(',')
			.map((v) => {
				const trimmed = v.trim();
				return normalizeLower ? trimmed.toLowerCase().replace(/^@/, '') : trimmed;
			})
			.filter(Boolean)
	);
}

function getAllowedDids(env?: RuntimeEnv | Partial<Env>): Set<string> {
	const resolved = getRuntimeEnv(env);
	return new Set([...ALLOWED_DIDS, ...parseCsvSet(resolved.ALLOWED_DIDS)]);
}

function getAllowedHandles(env?: RuntimeEnv | Partial<Env>): Set<string> {
	const resolved = getRuntimeEnv(env);
	return new Set([
		...ALLOWED_HANDLES.map((h) => h.toLowerCase().replace(/^@/, '')),
		...parseCsvSet(resolved.ALLOWED_HANDLES, true)
	]);
}

function getAdminDids(env?: RuntimeEnv | Partial<Env>): Set<string> {
	const resolved = getRuntimeEnv(env);
	return new Set([...FOUNDER_ADMIN_DIDS, ...parseCsvSet(resolved.ADMIN_DIDS)]);
}

/**
 * Check if a handle is on the raiser allowlist.
 * Callers must verify the handle bidirectionally against a DID first.
 */
export function isHandleAllowed(
	handle: string,
	env?: RuntimeEnv | Partial<Env>
): boolean {
	const resolved = getRuntimeEnv(env);
	if (resolved.BYPASS_ALLOWLIST === 'true') {
		return true;
	}

	const normalizedHandle = handle.toLowerCase().replace(/^@/, '');
	return getAllowedHandles(resolved).has(normalizedHandle);
}

/**
 * Check whether an authenticated DID is allowed to raise new cairns.
 */
export async function canRaiseCairn(
	did: string,
	env?: RuntimeEnv | Partial<Env>
): Promise<boolean> {
	if (!did) return false;

	const resolved = getRuntimeEnv(env);
	if (resolved.BYPASS_ALLOWLIST === 'true') {
		return true;
	}

	if (isMockMode(resolved) && did === MOCK_USER.did) {
		return true;
	}

	if (getAllowedDids(resolved).has(did)) {
		return true;
	}

	const verifiedHandle = await resolveDidToHandle(did, resolved);
	if (!verifiedHandle) {
		return false;
	}

	return isHandleAllowed(verifiedHandle, resolved);
}

/**
 * Check whether an authenticated DID has admin access (blocklist & reports moderation).
 */
export function isAdminDid(did: string, env?: RuntimeEnv | Partial<Env>): boolean {
	if (!did) return false;

	const resolved = getRuntimeEnv(env);
	if (isMockMode(resolved) && did === MOCK_USER.did) {
		return true;
	}

	return getAdminDids(resolved).has(did);
}

/** @deprecated Use `canRaiseCairn(did, env)` instead. */
export async function isDidAllowed(
	did: string,
	env?: RuntimeEnv | Partial<Env>
): Promise<boolean> {
	return canRaiseCairn(did, env);
}
