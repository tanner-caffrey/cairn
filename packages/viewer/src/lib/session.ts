import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { Redis } from "@upstash/redis";
import { getBaseUrl, getOAuthClient, isLoopbackBaseUrl } from "./oauth";
import { resolveDidToHandle } from "./pds";
import { CairnAgent } from "@cairn-garden/sdk";
import { Agent } from "@atproto/api";
import { isMockMode, MOCK_USER } from "./mock-data";
import { getMockCairnAgent, MockCairnAgent } from "./mock-agent";

export interface MockSession {
  did: string;
  handle: string;
  isMock: true;
}

let _redis: Redis | null = null;

function getRedis(): Redis | null {
  if (!process.env.KV_REST_API_URL || !process.env.KV_REST_API_TOKEN) {
    return null;
  }
  if (!_redis) {
    _redis = new Redis({
      url: process.env.KV_REST_API_URL,
      token: process.env.KV_REST_API_TOKEN,
    });
  }
  return _redis;
}

export async function getSession() {
  if (isMockMode()) {
    // In development (unless MOCK_MODE=false), auto-enable mock mode
    return {
      did: MOCK_USER.did,
      handle: MOCK_USER.handle,
      isMock: true as const,
    };
  }

  const did = await getLoginDid();

  if (!did) {
    return null;
  }

  try {
    const session = await getOAuthClient().restore(did);
    if (!session) {
      return null;
    }

    if (!session.handle) {
      const verifiedHandle = await resolveDidToHandle(session.did);
      return {
        ...session,
        handle: verifiedHandle ?? "",
      };
    }

    return session;
  } catch {
    return null;
  }
}

export async function getCairnAgent(): Promise<
  CairnAgent | MockCairnAgent | null
> {
  if (isMockMode()) {
    return getMockCairnAgent();
  }

  const oauthSession = await getSession();
  if (!oauthSession || "isMock" in oauthSession) {
    return null;
  }

  // Create Agent from @atproto/api using the OAuthSession
  const agent = new Agent(oauthSession.session);

  return new CairnAgent({ agent });
}

const SESSION_COOKIE = "cairn_session";
const SESSION_ID = /^[A-Za-z0-9_-]{43}$/;
const SESSION_TTL = 60 * 60 * 24 * 30; // 30 days, same as the stored OAuth session

// The cookie holds a random id and Redis maps it to the DID, so knowing
// someone's DID is not enough to act as them.
const sessionKey = (id: string) => `login-session:${id}`;
// Every session id of one account, so logging out can end all of them.
const accountKey = (did: string) => `login-sessions:${did}`;

/** Log this browser in. */
export async function startLoginSession(did: string) {
  const redis = getRedis();
  if (!redis) {
    throw new Error(
      "Redis is not configured (KV_REST_API_URL / KV_REST_API_TOKEN required for login sessions)"
    );
  }

  const id = randomBytes(32).toString("base64url");
  await redis.set(sessionKey(id), { did }, { ex: SESSION_TTL });
  await redis.sadd(accountKey(did), id);
  await redis.expire(accountKey(did), SESSION_TTL);

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, id, {
    httpOnly: true,
    secure:
      process.env.NODE_ENV === "production" &&
      !isLoopbackBaseUrl(getBaseUrl()),
    sameSite: "lax",
    maxAge: SESSION_TTL,
    path: "/",
  });
  // Older builds kept the DID itself in this cookie. It is no longer read.
  cookieStore.delete("cairn_did");
}

/**
 * Log out. Returns the DID that was logged in, if any.
 *
 * The caller revokes the account's OAuth session, which all of its browsers
 * share, so every login session of the account ends here, not only this one.
 */
export async function endLoginSession(): Promise<string | undefined> {
  const cookieStore = await cookies();
  const id = cookieStore.get(SESSION_COOKIE)?.value;
  const did = await getLoginDid();
  const redis = getRedis();

  if (redis && id && did) {
    try {
      const ids = await redis.smembers(accountKey(did));
      await redis.del(accountKey(did), sessionKey(id), ...ids.map(sessionKey));
    } catch (error) {
      console.error("Failed to end login sessions:", error);
    }
  }
  cookieStore.delete(SESSION_COOKIE);
  cookieStore.delete("cairn_did");
  return did;
}

async function getLoginDid(): Promise<string | undefined> {
  const cookieStore = await cookies();
  const id = cookieStore.get(SESSION_COOKIE)?.value;
  if (!id || !SESSION_ID.test(id)) {
    return undefined;
  }

  const redis = getRedis();
  if (!redis) {
    return undefined;
  }

  try {
    const session = await redis.get<{ did: string }>(sessionKey(id));
    return session?.did;
  } catch (error) {
    console.error("Failed to read login session:", error);
    return undefined;
  }
}
