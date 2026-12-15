import type { D1Database } from '@cloudflare/workers-types';
import type { Cookies, RequestEvent } from '@sveltejs/kit';
import { Agent } from '@atproto/api';
import {
	CairnAgent,
	supportsSpaces,
	type SpaceAccountAgent
} from '@cairn-garden/sdk';
import { getRuntimeEnv, type RuntimeEnv } from './env';
import { getBaseUrl, getOAuthClient, isLoopbackBaseUrl } from './oauth';
import { createPublicPdsAgent, resolveDidToHandle, resolvePdsEndpoint } from './pds';
import { isMockMode, MOCK_USER } from './mock-data';
import { getMockCairnAgent, MockCairnAgent } from './mock-agent';

export const SESSION_COOKIE = 'cairn_session';
export const MOCK_COOKIE = 'cairn_mock';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

export interface SessionInfo {
	did: string;
	handle: string;
	isMock: boolean;
}

export interface AuthenticatedAgentResult {
	cairnAgent: CairnAgent | MockCairnAgent;
	did: string;
	handle: string;
	pdsUrl: string | null;
	spacesSupported: boolean;
	isMock: boolean;
}

/**
 * True when ATProto Spaces features should be probed/used on the server
 * (mock mode or explicit `ENABLE_SPACES_SCOPE=true`). Keeps standard logins
 * fast by avoiding OAuth restore + Space XRPC probes when Spaces scopes weren't requested.
 */
export function isSpacesEnabled(env?: RuntimeEnv | Partial<Env>): boolean {
	const resolved = getRuntimeEnv(env);
	return isMockMode(resolved) || resolved.ENABLE_SPACES_SCOPE === 'true';
}

function bytesToBase64Url(bytes: Uint8Array): string {
	let binary = '';
	for (let i = 0; i < bytes.length; i++) {
		binary += String.fromCharCode(bytes[i]);
	}
	return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array | null {
	try {
		const padded = input.replace(/-/g, '+').replace(/_/g, '/');
		const padLength = (4 - (padded.length % 4)) % 4;
		const binary = atob(padded + '='.repeat(padLength));
		const out = new Uint8Array(binary.length);
		for (let i = 0; i < binary.length; i++) {
			out[i] = binary.charCodeAt(i);
		}
		return out;
	} catch {
		return null;
	}
}

const signingKeyCache = new Map<string, Promise<CryptoKey>>();

function getSigningKey(env?: RuntimeEnv | Partial<Env>): Promise<CryptoKey> {
	const resolved = getRuntimeEnv(env);
	const rawSecret =
		resolved.SESSION_SECRET?.trim() ||
		resolved.OAUTH_PRIVATE_KEY_JWK?.trim() ||
		'cairn-dev-session-secret-change-in-production';

	let cached = signingKeyCache.get(rawSecret);
	if (!cached) {
		const keyBytes = new TextEncoder().encode(rawSecret);
		cached = crypto.subtle
			.importKey(
				'raw',
				keyBytes,
				{ name: 'HMAC', hash: 'SHA-256' },
				false,
				['sign', 'verify']
			)
			.catch((err) => {
				signingKeyCache.delete(rawSecret);
				throw err;
			});
		if (signingKeyCache.size >= 8) {
			const oldest = signingKeyCache.keys().next().value;
			if (oldest !== undefined) signingKeyCache.delete(oldest);
		}
		signingKeyCache.set(rawSecret, cached);
	}
	return cached;
}

/**
 * Sign a DID (and optional verified handle) into an expiry-bounded HMAC-SHA256
 * cookie token using Web Crypto.
 */
export async function signSessionToken(
	did: string,
	env?: RuntimeEnv | Partial<Env>,
	ttlSeconds = SESSION_TTL_SECONDS,
	handle?: string
): Promise<string> {
	const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
	const payloadObj: { did: string; exp: number; handle?: string } = { did, exp };
	if (handle) {
		payloadObj.handle = handle;
	}
	const payload = JSON.stringify(payloadObj);
	const payloadB64 = bytesToBase64Url(new TextEncoder().encode(payload));
	const key = await getSigningKey(env);
	const sigBuffer = await crypto.subtle.sign(
		'HMAC',
		key,
		new TextEncoder().encode(payloadB64)
	);
	const sigB64 = bytesToBase64Url(new Uint8Array(sigBuffer));
	return `${payloadB64}.${sigB64}`;
}

export interface VerifiedSessionPayload {
	did: string;
	handle?: string;
}

/**
 * Verify an HMAC-SHA256 signed session cookie token and return `{ did, handle? }`
 * if valid and unexpired.
 */
export async function verifySessionPayload(
	token: string,
	env?: RuntimeEnv | Partial<Env>
): Promise<VerifiedSessionPayload | null> {
	if (!token || !token.includes('.')) return null;
	const parts = token.split('.');
	if (parts.length !== 2) return null;
	const [payloadB64, sigB64] = parts;
	if (!payloadB64 || !sigB64) return null;

	const sigBytes = base64UrlToBytes(sigB64);
	const payloadBytes = base64UrlToBytes(payloadB64);
	if (!sigBytes || !payloadBytes) return null;

	try {
		const key = await getSigningKey(env);
		const valid = await crypto.subtle.verify(
			'HMAC',
			key,
			sigBytes as BufferSource,
			new TextEncoder().encode(payloadB64)
		);
		if (!valid) return null;

		const parsed = JSON.parse(new TextDecoder().decode(payloadBytes)) as {
			did?: unknown;
			handle?: unknown;
			exp?: unknown;
		};
		if (typeof parsed.did !== 'string' || !parsed.did.startsWith('did:')) {
			return null;
		}
		if (typeof parsed.exp !== 'number' || parsed.exp <= Math.floor(Date.now() / 1000)) {
			return null;
		}
		return {
			did: parsed.did,
			handle: typeof parsed.handle === 'string' ? parsed.handle : undefined
		};
	} catch {
		return null;
	}
}

/**
 * Verify an HMAC-SHA256 signed session cookie token and return the DID if valid and unexpired.
 */
export async function verifySessionToken(
	token: string,
	env?: RuntimeEnv | Partial<Env>
): Promise<string | null> {
	const verified = await verifySessionPayload(token, env);
	return verified?.did ?? null;
}

export async function setSessionCookie(
	cookies: Cookies,
	did: string,
	origin?: string,
	env?: RuntimeEnv | Partial<Env>,
	handle?: string
): Promise<void> {
	const token = await signSessionToken(did, env, SESSION_TTL_SECONDS, handle);
	const baseUrl = getBaseUrl(origin, env);
	const secure = !isLoopbackBaseUrl(baseUrl) && baseUrl.startsWith('https://');

	cookies.set(SESSION_COOKIE, token, {
		httpOnly: true,
		secure,
		sameSite: 'lax',
		maxAge: SESSION_TTL_SECONDS,
		path: '/'
	});
}

export function setMockCookie(
	cookies: Cookies,
	origin?: string,
	env?: RuntimeEnv | Partial<Env>
): void {
	const baseUrl = getBaseUrl(origin, env);
	const secure = !isLoopbackBaseUrl(baseUrl) && baseUrl.startsWith('https://');

	cookies.set(MOCK_COOKIE, 'true', {
		httpOnly: true,
		secure,
		sameSite: 'lax',
		maxAge: 60 * 60 * 24 * 7,
		path: '/'
	});
}

export function clearSessionCookies(cookies: Cookies): void {
	cookies.delete(SESSION_COOKIE, { path: '/' });
	cookies.delete(MOCK_COOKIE, { path: '/' });
	cookies.delete('cairn_did', { path: '/' });
}

/**
 * Resolve lightweight session info (DID + handle) purely from the HMAC-signed
 * `cairn_session` cookie (NEVER calls `oauthClient.restore()` or `JoseKey`).
 */
export async function getSession(
	event: Pick<RequestEvent, 'cookies' | 'url' | 'platform' | 'locals'>
): Promise<SessionInfo | null> {
	const env = event.locals?.runtimeEnv ?? getRuntimeEnv(event.platform?.env);
	const db = event.locals?.db ?? event.platform?.env?.DB;

	if (isMockMode(env)) {
		return {
			did: MOCK_USER.did,
			handle: MOCK_USER.handle,
			isMock: true
		};
	}

	const rawToken = event.cookies.get(SESSION_COOKIE);
	if (!rawToken) return null;

	const verified = await verifySessionPayload(rawToken, env);
	if (!verified) return null;

	// Use handle embedded in signed cookie to avoid redundant PLC/DoH lookups;
	// fall back to D1/memory-cached bidirectional resolution for older cookies.
	const handle = verified.handle || (await resolveDidToHandle(verified.did, env, db)) || '';
	return {
		did: verified.did,
		handle,
		isMock: false
	};
}

/**
 * Fast read-only CairnAgent for public `com.atproto.repo.*` reads on a user's PDS.
 * Performs ZERO OAuth session restoration, ZERO `JoseKey` imports, and ZERO DPoP
 * JWT signing — keeping Cloudflare Workers SSR CPU time well under the 10ms Free Tier limit.
 */
export async function getPublicCairnAgent(
	did: string,
	env?: RuntimeEnv | Partial<Env>,
	db?: D1Database,
	knownHandle?: string
): Promise<AuthenticatedAgentResult | null> {
	const resolvedEnv = getRuntimeEnv(env);

	if (isMockMode(resolvedEnv)) {
		return {
			cairnAgent: getMockCairnAgent(),
			did: MOCK_USER.did,
			handle: MOCK_USER.handle,
			pdsUrl: 'https://mock.pds.test',
			spacesSupported: true,
			isMock: true
		};
	}

	if (!did) return null;

	const [pdsUrl, handle] = await Promise.all([
		resolvePdsEndpoint(did, resolvedEnv, db),
		knownHandle ? Promise.resolve(knownHandle) : resolveDidToHandle(did, resolvedEnv, db)
	]);

	if (!pdsUrl) return null;

	const agent = createPublicPdsAgent(pdsUrl, resolvedEnv, db);
	const cairnAgent = new CairnAgent({ agent, did });

	return {
		cairnAgent,
		did,
		handle: handle ?? '',
		pdsUrl,
		spacesSupported: false,
		isMock: false
	};
}

/**
 * Restore the full OAuth-authenticated CairnAgent (or MockCairnAgent in mock mode)
 * for mutations (`POST /api/cairns/*`, `POST /api/upload`) or private Spaces reads.
 */
export async function getAuthenticatedAgent(
	event: Pick<RequestEvent, 'cookies' | 'url' | 'platform' | 'locals'>
): Promise<AuthenticatedAgentResult | null> {
	const env = event.locals?.runtimeEnv ?? getRuntimeEnv(event.platform?.env);
	const db = event.locals?.db ?? event.platform?.env?.DB;

	if (isMockMode(env)) {
		return {
			cairnAgent: getMockCairnAgent(),
			did: MOCK_USER.did,
			handle: MOCK_USER.handle,
			pdsUrl: 'https://mock.pds.test',
			spacesSupported: true,
			isMock: true
		};
	}

	const rawToken = event.cookies.get(SESSION_COOKIE);
	if (!rawToken) return null;

	const verified = await verifySessionPayload(rawToken, env);
	if (!verified) return null;
	const did = verified.did;

	try {
		const oauthClient = getOAuthClient(event.url.origin, env, db);
		const oauthSession = await oauthClient.restore(did);
		if (!oauthSession) return null;

		const agent = new Agent(oauthSession.session);
		const cairnAgent = new CairnAgent({
			agent,
			spaceAgent: oauthSession.session as unknown as SpaceAccountAgent
		});

		const [verifiedHandle, pdsUrl] = await Promise.all([
			verified.handle
				? Promise.resolve(verified.handle)
				: resolveDidToHandle(did, env, db),
			resolvePdsEndpoint(did, env, db)
		]);

		const spacesSupported =
			isSpacesEnabled(env) && pdsUrl ? await supportsSpaces(pdsUrl) : false;

		return {
			cairnAgent,
			did,
			handle: verifiedHandle ?? oauthSession.handle ?? '',
			pdsUrl,
			spacesSupported,
			isMock: false
		};
	} catch (error) {
		console.error('Failed to restore authenticated CairnAgent:', error);
		return null;
	}
}
