import {
  createNodeOAuthClient,
  type NodeSavedSession,
  type NodeSavedState,
  type CairnNodeOAuthClient,
} from "@cairn-garden/oauth/node";
import { Redis } from "@upstash/redis";

const getBaseUrl = () => {
  if (process.env.NEXT_PUBLIC_BASE_URL) {
    return process.env.NEXT_PUBLIC_BASE_URL;
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  return "http://localhost:3000";
};

const redis = new Redis({
  url: process.env.KV_REST_API_URL!,
  token: process.env.KV_REST_API_TOKEN!,
});

function createRedisStore<T>(prefix: string) {
  return {
    async get(key: string): Promise<T | undefined> {
      const value = await redis.get<T>(`${prefix}:${key}`);
      return value ?? undefined;
    },
    async set(key: string, value: T): Promise<void> {
      // State entries expire after 10 minutes, sessions after 30 days
      const ttl = prefix === "state" ? 600 : 60 * 60 * 24 * 30;
      await redis.set(`${prefix}:${key}`, value, { ex: ttl });
    },
    async del(key: string): Promise<void> {
      await redis.del(`${prefix}:${key}`);
    },
  };
}

const sessionStore = createRedisStore<NodeSavedSession>("oauth:session");
const stateStore = createRedisStore<NodeSavedState>("oauth:state");

let _oauthClient: CairnNodeOAuthClient | null = null;

export function getOAuthClient(): CairnNodeOAuthClient {
  if (!_oauthClient) {
    const baseUrl = getBaseUrl();
    _oauthClient = createNodeOAuthClient({
      clientId: `${baseUrl}/oauth-client-metadata.json`,
      redirectUri: `${baseUrl}/api/auth/callback`,
      scope: "atproto transition:generic",
      sessionStore,
      stateStore,
    });
  }
  return _oauthClient;
}

export { sessionStore };
