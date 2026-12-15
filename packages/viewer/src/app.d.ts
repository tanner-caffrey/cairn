import type { D1Database, ExecutionContext, CacheStorage, Fetcher } from '@cloudflare/workers-types';
import type { RuntimeEnv } from '$lib/server/env';
import type { SessionInfo } from '$lib/server/session';

declare global {
	interface Env {
		DB?: D1Database;
		ASSETS?: Fetcher;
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
	}

	namespace App {
		interface Locals {
			session: SessionInfo | null;
			runtimeEnv: RuntimeEnv;
			db: D1Database | undefined;
		}

		interface Platform {
			env: Env;
			ctx: ExecutionContext;
			caches: CacheStorage & { default: Cache };
		}
	}
}

export {};
