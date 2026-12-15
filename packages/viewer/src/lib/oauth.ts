import { randomBytes } from "node:crypto";
import {
  CAIRN_OAUTH_SCOPE,
  createNodeOAuthClient,
  type NodeSavedSession,
  type NodeSavedState,
  type CairnNodeOAuthClient,
  type RuntimeLock,
} from "@cairn-garden/oauth/node";
import { Redis } from "@upstash/redis";

const STATE_TTL_SECONDS = 600; // 10 minutes
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const LOCK_TTL_SECONDS = 30;
const LOCK_MAX_WAIT_MS = 10_000;
const LOCK_BASE_DELAY_MS = 50;
const LOCK_MAX_DELAY_MS = 500;

const RELEASE_LOCK_SCRIPT = `
  if redis.call("GET", KEYS[1]) == ARGV[1] then
    return redis.call("DEL", KEYS[1])
  else
    return 0
  end
`;

export function getBaseUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_BASE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000");

  return raw.replace(/\/+$/, "");
}

export function isLoopbackBaseUrl(baseUrl: string): boolean {
  return (
    baseUrl.startsWith("http://localhost") ||
    baseUrl.startsWith("http://127.0.0.1")
  );
}

export interface OAuthClientMetadata {
  client_id: string;
  client_name?: string;
  client_uri?: string;
  redirect_uris: string[];
  scope: string;
  grant_types: string[];
  response_types: string[];
  application_type: "web" | "native";
  token_endpoint_auth_method: "private_key_jwt" | "none";
  token_endpoint_auth_signing_alg?: "ES256";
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

function resolveOAuthConfig(): ResolvedOAuthConfig {
  const baseUrl = getBaseUrl();
  const isLoopback = isLoopbackBaseUrl(baseUrl);
  const scope = CAIRN_OAUTH_SCOPE;

  if (isLoopback) {
    let port = "3000";
    try {
      const parsed = new URL(baseUrl);
      if (parsed.port) {
        port = parsed.port;
      }
    } catch {
      // Fall back to default port 3000
    }
    const redirectUri = `http://127.0.0.1:${port}/api/auth/callback`;
    const clientId = `http://localhost?redirect_uri=${encodeURIComponent(redirectUri)}&scope=${encodeURIComponent(scope)}`;
    return {
      baseUrl,
      isLoopback: true,
      clientId,
      redirectUri,
      scope,
    };
  }

  const privateKeyJwk = process.env.OAUTH_PRIVATE_KEY_JWK?.trim() || undefined;
  const jwksUri = privateKeyJwk ? `${baseUrl}/oauth-jwks.json` : undefined;

  return {
    baseUrl,
    isLoopback: false,
    clientId: `${baseUrl}/oauth-client-metadata.json`,
    redirectUri: `${baseUrl}/api/auth/callback`,
    jwksUri,
    privateKeyJwk,
    scope,
  };
}

/**
 * Shared OAuth client metadata builder so `NodeOAuthClient` and
 * `/oauth-client-metadata.json` never drift.
 */
export function getOAuthClientMetadata(): OAuthClientMetadata {
  const cfg = resolveOAuthConfig();

  if (cfg.isLoopback) {
    return {
      client_id: cfg.clientId,
      redirect_uris: [cfg.redirectUri],
      scope: cfg.scope,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      application_type: "native",
      token_endpoint_auth_method: "none",
      dpop_bound_access_tokens: true,
    };
  }

  const base: OAuthClientMetadata = {
    client_id: cfg.clientId,
    client_name: "Cairn",
    client_uri: cfg.baseUrl,
    redirect_uris: [cfg.redirectUri],
    scope: cfg.scope,
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    application_type: "web",
    token_endpoint_auth_method: cfg.privateKeyJwk ? "private_key_jwt" : "none",
    dpop_bound_access_tokens: true,
  };

  if (cfg.privateKeyJwk && cfg.jwksUri) {
    base.token_endpoint_auth_signing_alg = "ES256";
    base.jwks_uri = cfg.jwksUri;
  }

  return base;
}

let _redis: Redis | null = null;

function getRedis(): Redis {
  if (!_redis) {
    _redis = new Redis({
      url: process.env.KV_REST_API_URL!,
      token: process.env.KV_REST_API_TOKEN!,
    });
  }
  return _redis;
}

function createRedisStore<T>(prefix: string, ttlSeconds: number) {
  return {
    async get(key: string): Promise<T | undefined> {
      const value = await getRedis().get<T>(`${prefix}:${key}`);
      return value ?? undefined;
    },
    async set(key: string, value: T): Promise<void> {
      await getRedis().set(`${prefix}:${key}`, value, { ex: ttlSeconds });
    },
    async del(key: string): Promise<void> {
      await getRedis().del(`${prefix}:${key}`);
    },
  };
}

/**
 * Redis-backed distributed lock so concurrent serverless invocations
 * never race on single-use ATProto refresh tokens.
 */
export const requestLock: RuntimeLock = async (name, fn) => {
  const client = getRedis();
  const key = `oauth:lock:${name}`;
  const token = randomBytes(16).toString("hex");
  const deadline = Date.now() + LOCK_MAX_WAIT_MS;
  let attempt = 0;
  let acquired = false;

  while (Date.now() < deadline) {
    const result = await client.set(key, token, {
      nx: true,
      ex: LOCK_TTL_SECONDS,
    });
    if (result === "OK") {
      acquired = true;
      break;
    }

    const jitter = Math.floor(Math.random() * 25);
    const delay =
      Math.min(LOCK_BASE_DELAY_MS * Math.pow(1.5, attempt), LOCK_MAX_DELAY_MS) +
      jitter;
    attempt += 1;

    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    await new Promise((resolve) =>
      setTimeout(resolve, Math.min(delay, remaining))
    );
  }

  if (!acquired) {
    throw new Error(
      `Failed to acquire OAuth lock "${name}" within ${LOCK_MAX_WAIT_MS}ms`
    );
  }

  try {
    return await fn();
  } finally {
    try {
      await client.eval(RELEASE_LOCK_SCRIPT, [key], [token]);
    } catch {
      try {
        const current = await client.get<string>(key);
        if (current === token) {
          await client.del(key);
        }
      } catch (releaseErr) {
        console.error(`Failed to release OAuth lock "${name}":`, releaseErr);
      }
    }
  }
};

const sessionStore = createRedisStore<NodeSavedSession>(
  "oauth:session",
  SESSION_TTL_SECONDS
);
const stateStore = createRedisStore<NodeSavedState>(
  "oauth:state",
  STATE_TTL_SECONDS
);

let _oauthClient: CairnNodeOAuthClient | null = null;

export function getOAuthClient(): CairnNodeOAuthClient {
  if (!_oauthClient) {
    const cfg = resolveOAuthConfig();

    if (
      !cfg.isLoopback &&
      !cfg.privateKeyJwk &&
      process.env.NODE_ENV === "production"
    ) {
      console.warn(
        "OAUTH_PRIVATE_KEY_JWK is not set; falling back to public OAuth client (token_endpoint_auth_method=none)."
      );
    }

    _oauthClient = createNodeOAuthClient({
      clientId: cfg.clientId,
      redirectUri: cfg.redirectUri,
      scope: cfg.scope,
      clientName: cfg.isLoopback ? undefined : "Cairn",
      clientUri: cfg.isLoopback ? undefined : cfg.baseUrl,
      privateKeyJwk: cfg.privateKeyJwk,
      jwksUri: cfg.jwksUri,
      requestLock,
      sessionStore,
      stateStore,
    });
  }
  return _oauthClient;
}

export { sessionStore, stateStore };
