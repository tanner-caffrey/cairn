import type { D1Database } from '@cloudflare/workers-types';
import {
	CAIRN_FULL_OAUTH_SCOPE,
	CAIRN_OAUTH_SCOPE,
	createNodeOAuthClient,
	type CairnNodeOAuthClient,
	type NodeSavedSession,
	type NodeSavedState,
	type RuntimeLock
} from '@cairn-garden/oauth/node';
import { getRuntimeEnv, type RuntimeEnv } from './env';
import { getStore, type CairnStore } from './store';

const STATE_TTL_SECONDS = 600; // 10 minutes
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const LOCK_TTL_SECONDS = 30;
const LOCK_MAX_WAIT_MS = 10_000;
const LOCK_BASE_DELAY_MS = 50;
const LOCK_MAX_DELAY_MS = 500;

export function getBaseUrl(requestOrigin?: string, env?: RuntimeEnv | Partial<Env>): string {
	const resolved = getRuntimeEnv(env);
	const raw =
		(requestOrigin && /^https?:\/\//i.test(requestOrigin) ? requestOrigin : undefined) ||
		resolved.APP_URL ||
		'http://localhost:5173';

	return raw.replace(/\/+$/, '');
}

export function isLoopbackBaseUrl(baseUrl: string): boolean {
	return (
		baseUrl.startsWith('http://localhost') || baseUrl.startsWith('http://127.0.0.1')
	);
}

export function getOAuthScope(env?: RuntimeEnv | Partial<Env>): string {
	const resolved = getRuntimeEnv(env);
	return resolved.ENABLE_SPACES_SCOPE === 'true'
		? CAIRN_FULL_OAUTH_SCOPE
		: CAIRN_OAUTH_SCOPE;
}

export interface OAuthClientMetadata {
	client_id: string;
	client_name?: string;
	client_uri?: string;
	redirect_uris: string[];
	scope: string;
	grant_types: string[];
	response_types: string[];
	application_type: 'web' | 'native';
	token_endpoint_auth_method: 'private_key_jwt' | 'none';
	token_endpoint_auth_signing_alg?: 'ES256';
	jwks_uri?: string;
	dpop_bound_access_tokens: true;
}

interface ResolvedOAuthConfig {
	baseUrl: string;
	isLoopback: boolean;
	clientId: string;
	redirectUri: string;
	jwksUri?: string;
	privateKeyJwk?: string;
	scope: string;
}

function resolveOAuthConfig(
	requestOrigin?: string,
	env?: RuntimeEnv | Partial<Env>
): ResolvedOAuthConfig {
	const resolved = getRuntimeEnv(env);
	const baseUrl = getBaseUrl(requestOrigin, resolved);
	const isLoopback = isLoopbackBaseUrl(baseUrl);
	const scope = getOAuthScope(resolved);

	if (isLoopback) {
		let port = '5173';
		try {
			const parsed = new URL(baseUrl);
			if (parsed.port) {
				port = parsed.port;
			}
		} catch {
			// default port
		}
		const redirectUri = `http://127.0.0.1:${port}/api/auth/callback`;
		const clientId = `http://localhost?redirect_uri=${encodeURIComponent(redirectUri)}&scope=${encodeURIComponent(scope)}`;
		return {
			baseUrl,
			isLoopback: true,
			clientId,
			redirectUri,
			scope
		};
	}

	const privateKeyJwk = resolved.OAUTH_PRIVATE_KEY_JWK?.trim() || undefined;
	const jwksUri = privateKeyJwk ? `${baseUrl}/oauth-jwks.json` : undefined;

	return {
		baseUrl,
		isLoopback: false,
		clientId: `${baseUrl}/oauth-client-metadata.json`,
		redirectUri: `${baseUrl}/api/auth/callback`,
		jwksUri,
		privateKeyJwk,
		scope
	};
}

/**
 * Shared OAuth client metadata builder so `NodeOAuthClient` and
 * `/oauth-client-metadata.json` never drift across domains or loopback dev.
 */
export function getOAuthClientMetadata(
	requestOrigin?: string,
	env?: RuntimeEnv | Partial<Env>
): OAuthClientMetadata {
	const cfg = resolveOAuthConfig(requestOrigin, env);

	if (cfg.isLoopback) {
		return {
			client_id: cfg.clientId,
			redirect_uris: [cfg.redirectUri],
			scope: cfg.scope,
			grant_types: ['authorization_code', 'refresh_token'],
			response_types: ['code'],
			application_type: 'native',
			token_endpoint_auth_method: 'none',
			dpop_bound_access_tokens: true
		};
	}

	const base: OAuthClientMetadata = {
		client_id: cfg.clientId,
		client_name: 'Cairn',
		client_uri: cfg.baseUrl,
		redirect_uris: [cfg.redirectUri],
		scope: cfg.scope,
		grant_types: ['authorization_code', 'refresh_token'],
		response_types: ['code'],
		application_type: 'web',
		token_endpoint_auth_method: cfg.privateKeyJwk ? 'private_key_jwt' : 'none',
		dpop_bound_access_tokens: true
	};

	if (cfg.privateKeyJwk && cfg.jwksUri) {
		base.token_endpoint_auth_signing_alg = 'ES256';
		base.jwks_uri = cfg.jwksUri;
	}

	return base;
}

function createKvStoreAdapter<T>(
	store: CairnStore,
	prefix: string,
	ttlSeconds: number
) {
	return {
		async get(key: string): Promise<T | undefined> {
			return store.kvGet<T>(`${prefix}:${key}`);
		},
		async set(key: string, value: T): Promise<void> {
			await store.kvSet(`${prefix}:${key}`, value, ttlSeconds);
		},
		async del(key: string): Promise<void> {
			await store.kvDel(`${prefix}:${key}`);
		}
	};
}

/**
 * Create a D1/store-backed distributed RuntimeLock with bounded retry/backoff
 * and compare-and-delete safe release so concurrent Workers never race on
 * single-use ATProto refresh tokens.
 */
export function createRequestLock(store: CairnStore): RuntimeLock {
	return async (name, fn) => {
		const deadline = Date.now() + LOCK_MAX_WAIT_MS;
		let attempt = 0;
		let token: string | null = null;

		while (Date.now() < deadline) {
			token = await store.acquireLock(name, LOCK_TTL_SECONDS);
			if (token) break;

			const jitter = Math.floor(Math.random() * 25);
			const delay =
				Math.min(LOCK_BASE_DELAY_MS * Math.pow(1.5, attempt), LOCK_MAX_DELAY_MS) +
				jitter;
			attempt += 1;

			const remaining = deadline - Date.now();
			if (remaining <= 0) break;
			await new Promise((resolve) => setTimeout(resolve, Math.min(delay, remaining)));
		}

		if (!token) {
			throw new Error(
				`Failed to acquire OAuth lock "${name}" within ${LOCK_MAX_WAIT_MS}ms`
			);
		}

		try {
			return await fn();
		} finally {
			try {
				await store.releaseLock(name, token);
			} catch (err) {
				console.error(`Failed to release OAuth lock "${name}":`, err);
			}
		}
	};
}

/**
 * Build a request-scoped CairnNodeOAuthClient bound to the active origin,
 * runtime environment, and D1 database binding (never leaking I/O bindings across requests).
 */
export function getOAuthClient(
	requestOrigin?: string,
	env?: RuntimeEnv | Partial<Env>,
	db?: D1Database
): CairnNodeOAuthClient {
	const cfg = resolveOAuthConfig(requestOrigin, env);
	const store = getStore(db);

	const sessionStore = createKvStoreAdapter<NodeSavedSession>(
		store,
		'oauth:session',
		SESSION_TTL_SECONDS
	);
	const stateStore = createKvStoreAdapter<NodeSavedState>(
		store,
		'oauth:state',
		STATE_TTL_SECONDS
	);

	return createNodeOAuthClient({
		clientId: cfg.clientId,
		redirectUri: cfg.redirectUri,
		scope: cfg.scope,
		clientName: cfg.isLoopback ? undefined : 'Cairn',
		clientUri: cfg.isLoopback ? undefined : cfg.baseUrl,
		privateKeyJwk: cfg.privateKeyJwk,
		jwksUri: cfg.jwksUri,
		requestLock: createRequestLock(store),
		sessionStore,
		stateStore
	});
}
