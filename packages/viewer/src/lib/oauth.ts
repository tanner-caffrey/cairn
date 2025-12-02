import {
  createNodeOAuthClient,
  createMemoryStore,
  type NodeSavedSession,
  type NodeSavedState,
  type CairnNodeOAuthClient,
} from "@cairn-garden/oauth/node";

const getBaseUrl = () => {
  // Use explicit base URL if set
  if (process.env.NEXT_PUBLIC_BASE_URL) {
    return process.env.NEXT_PUBLIC_BASE_URL;
  }
  // Use production URL on Vercel (not preview URLs)
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  return "http://localhost:3000";
};

// In production, use Redis/database stores
// For now, using memory stores (sessions lost on restart)
const sessionStore = createMemoryStore<NodeSavedSession>();
const stateStore = createMemoryStore<NodeSavedState>();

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
