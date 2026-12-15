import type { Cookies, RequestEvent } from '@sveltejs/kit';
import { Agent } from '@atproto/api';
import {
	CairnAgent,
	supportsSpaces,
	type SpaceAccountAgent
} from '@cairn-garden/sdk';
import { getRuntimeEnv, type RuntimeEnv } from './env';
import { getBaseUrl, getOAuthClient, isLoopbackBaseUrl } from './oauth';
import { resolveDidToHandle, resolvePdsEndpoint } from './pds';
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

async function getSigningKey(env?: RuntimeEnv | Partial<Env>): Promise<CryptoKey> {
	const resolved = getRuntimeEnv(env);
	const rawSecret =
		resolved.SESSION_SECRET?.trim() ||
		resolved.OAUTH_PRIVATE_KEY_JWK?.trim() ||
		'cairn-dev-session-secret-change-in-production';

	const keyBytes = new TextEncoder().encode(rawSecret);
	return crypto.subtle.importKey(
		'raw',
		keyBytes,
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign', 'verify']
	);
}

/**
 * Sign a DID into an expiry-bounded HMAC-SHA256 cookie token using Web Crypto.
 */
export async function signSessionToken(
	did: string,
	env?: RuntimeEnv | Partial<Env>,
	ttlSeconds = SESSION_TTL_SECONDS
): Promise<string> {
	const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
	const payload = JSON.stringify({ did, exp });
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

/**
 * Verify an HMAC-SHA256 signed session cookie token and return the DID if valid and unexpired.
 */
export async function verifySessionToken(
	token: string,
	env?: RuntimeEnv | Partial<Env>
): Promise<string | null> {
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
			exp?: unknown;
		};
		if (typeof parsed.did !== 'string' || !parsed.did.startsWith('did:')) {
			return null;
		}
		if (typeof parsed.exp !== 'number' || parsed.exp <= Math.floor(Date.now() / 1000)) {
			return null;
		}
		return parsed.did;
	} catch {
		return null;
	}
}

export async function setSessionCookie(
	cookies: Cookies,
	did: string,
	origin?: string,
	env?: RuntimeEnv | Partial<Env>
): Promise<void> {
	const token = await signSessionToken(did, env);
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
 * Resolve the current lightweight session info (DID + verified handle) from cookies.
 */
export async function getSession(
	event: Pick<RequestEvent, 'cookies' | 'url' | 'platform' | 'locals'>
): Promise<SessionInfo | null> {
	const env = event.locals?.runtimeEnv ?? getRuntimeEnv(event.platform?.env);

	if (isMockMode(env)) {
		return {
			did: MOCK_USER.did,
			handle: MOCK_USER.handle,
			isMock: true
		};
	}

	const rawToken = event.cookies.get(SESSION_COOKIE);
	if (!rawToken) return null;

	const did = await verifySessionToken(rawToken, env);
	if (!did) return null;

	const verifiedHandle = (await resolveDidToHandle(did, env)) ?? '';
	return {
		did,
		handle: verifiedHandle,
		isMock: false
	};
}

/**
 * Restore the authenticated CairnAgent (or MockCairnAgent in mock mode)
 * along with PDS endpoint and ATProto Spaces capability status.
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

	const did = await verifySessionToken(rawToken, env);
	if (!did) return null;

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
			resolveDidToHandle(did, env),
			resolvePdsEndpoint(did, env)
		]);

		const spacesSupported = pdsUrl ? await supportsSpaces(pdsUrl) : false;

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
