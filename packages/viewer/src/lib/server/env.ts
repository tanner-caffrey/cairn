/**
 * Unified runtime environment accessor that reads from Cloudflare Workers
 * `platform.env` first and falls back to `process.env` so Vitest, `vite dev`,
 * `wrangler dev`, and production Workers all behave consistently.
 */
export interface RuntimeEnv {
	OAUTH_PRIVATE_KEY_JWK?: string;
	VIEW_COUNT_SALT?: string;
	ALLOWED_DIDS?: string;
	ALLOWED_HANDLES?: string;
	ADMIN_DIDS?: string;
	BYPASS_ALLOWLIST?: string;
	MOCK_MODE?: string;
	APP_URL?: string;
	SESSION_SECRET?: string;
	ENABLE_SPACES_SCOPE?: string;
	ATPROTO_RELAY_URL?: string;
	NODE_ENV?: string;
}

const ENV_KEYS: ReadonlyArray<keyof RuntimeEnv> = [
	'OAUTH_PRIVATE_KEY_JWK',
	'VIEW_COUNT_SALT',
	'ALLOWED_DIDS',
	'ALLOWED_HANDLES',
	'ADMIN_DIDS',
	'BYPASS_ALLOWLIST',
	'MOCK_MODE',
	'APP_URL',
	'SESSION_SECRET',
	'ENABLE_SPACES_SCOPE',
	'ATPROTO_RELAY_URL',
	'NODE_ENV'
];

function readProcessEnv(key: string): string | undefined {
	if (typeof process === 'undefined' || !process.env) {
		return undefined;
	}
	const val = process.env[key];
	return typeof val === 'string' ? val : undefined;
}

export function getRuntimeEnv(platformEnv?: Partial<Env> | RuntimeEnv): RuntimeEnv {
	const resolved: RuntimeEnv = {};

	for (const key of ENV_KEYS) {
		const fromPlatform =
			platformEnv && key in platformEnv
				? (platformEnv as Record<string, unknown>)[key]
				: undefined;
		if (typeof fromPlatform === 'string' && fromPlatform.length > 0) {
			resolved[key] = fromPlatform;
			continue;
		}
		// Preserve explicit empty/false strings on platformEnv for booleans like MOCK_MODE
		if (typeof fromPlatform === 'string' && key === 'MOCK_MODE') {
			resolved[key] = fromPlatform;
			continue;
		}
		const fromProcess = readProcessEnv(key);
		if (fromProcess !== undefined) {
			resolved[key] = fromProcess;
		}
	}

	return resolved;
}
