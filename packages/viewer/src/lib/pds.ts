import { IdResolver } from "@atproto/identity";
import { AtpAgent } from "@atproto/api";
import { isMockMode, resolveMockDidToHandle } from "./mock-data";

const resolver = new IdResolver();

const POSITIVE_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const NEGATIVE_CACHE_TTL_MS = 60 * 1000; // 1 minute
const MAX_CACHE_ENTRIES = 1000;

interface HandleCacheEntry {
  handle: string | null;
  expiresAt: number;
}

const didToHandleCache = new Map<string, HandleCacheEntry>();

function setHandleCache(did: string, handle: string | null, ttlMs: number): void {
  if (didToHandleCache.size >= MAX_CACHE_ENTRIES && !didToHandleCache.has(did)) {
    const oldestKey = didToHandleCache.keys().next().value;
    if (oldestKey !== undefined) {
      didToHandleCache.delete(oldestKey);
    }
  }
  didToHandleCache.set(did, {
    handle,
    expiresAt: Date.now() + ttlMs,
  });
}

/**
 * Resolve a DID to its ATProto handle with bidirectional verification.
 * Reads `alsoKnownAs` from the DID document and verifies that resolving the
 * claimed handle points back to the exact same DID. Returns `null` if unverified.
 */
export async function resolveDidToHandle(did: string): Promise<string | null> {
  if (!did) return null;

  if (isMockMode()) {
    const mockHandle = resolveMockDidToHandle(did);
    if (mockHandle) return mockHandle;
  }

  const now = Date.now();
  const cached = didToHandleCache.get(did);
  if (cached && cached.expiresAt > now) {
    return cached.handle;
  }

  try {
    const didDoc = await resolver.did.resolve(did);
    if (!didDoc?.alsoKnownAs?.length) {
      setHandleCache(did, null, NEGATIVE_CACHE_TTL_MS);
      return null;
    }

    for (const uri of didDoc.alsoKnownAs) {
      if (!uri.startsWith("at://")) continue;
      const claimedHandle = uri.slice("at://".length).trim().toLowerCase();
      if (!claimedHandle) continue;

      try {
        const resolvedDid = await resolver.handle.resolve(claimedHandle);
        if (resolvedDid === did) {
          setHandleCache(did, claimedHandle, POSITIVE_CACHE_TTL_MS);
          return claimedHandle;
        }
      } catch {
        // Continue checking any other at:// aliases in alsoKnownAs
      }
    }

    setHandleCache(did, null, NEGATIVE_CACHE_TTL_MS);
    return null;
  } catch (error) {
    console.error("Failed to resolve DID to handle:", error);
    return null;
  }
}

export async function resolvePds(handleOrDid: string): Promise<string | null> {
  try {
    let did = handleOrDid;

    // If it's a handle, resolve to DID first
    if (!handleOrDid.startsWith("did:")) {
      const handle = handleOrDid.startsWith("@") ? handleOrDid.slice(1) : handleOrDid;
      const resolved = await resolver.handle.resolve(handle);
      if (!resolved) return null;
      did = resolved;
    }

    // Resolve DID document to find PDS
    const didDoc = await resolver.did.resolve(did);
    if (!didDoc) return null;

    const pdsService = didDoc.service?.find(
      (s) => s.id === "#atproto_pds" || s.id === `${did}#atproto_pds`
    );

    if (!pdsService || typeof pdsService.serviceEndpoint !== "string") {
      return null;
    }

    return pdsService.serviceEndpoint;
  } catch (error) {
    console.error("Failed to resolve PDS:", error);
    return null;
  }
}

export async function getAgentForHandle(handleOrDid: string): Promise<AtpAgent | null> {
  const pdsUrl = await resolvePds(handleOrDid);
  if (!pdsUrl) return null;

  return new AtpAgent({ service: pdsUrl });
}
