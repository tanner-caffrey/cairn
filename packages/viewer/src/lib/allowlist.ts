import { isMockMode, MOCK_USER } from "./mock-data";

/**
 * Raiser allowlist configuration.
 *
 * Any ATProto account can sign in to visit cairns, leave tokens, and carry charms.
 * This allowlist only gates who can raise new cairns.
 */
const ALLOWED_DIDS: string[] = [];

const ALLOWED_HANDLES: string[] = [
  "gwynnie.gay",
];

function getAllowedDids(): Set<string> {
  const envDids =
    process.env.ALLOWED_DIDS?.split(",")
      .map((d) => d.trim())
      .filter(Boolean) ?? [];
  return new Set([...ALLOWED_DIDS, ...envDids]);
}

function getAllowedHandles(): Set<string> {
  const envHandles =
    process.env.ALLOWED_HANDLES?.split(",")
      .map((h) => h.trim().toLowerCase().replace(/^@/, ""))
      .filter(Boolean) ?? [];
  return new Set([
    ...ALLOWED_HANDLES.map((h) => h.toLowerCase().replace(/^@/, "")),
    ...envHandles,
  ]);
}

/**
 * Check if a handle is on the raiser allowlist.
 * Note: callers must ensure the handle has been bidirectionally verified against a DID.
 */
export function isHandleAllowed(handle: string): boolean {
  if (process.env.BYPASS_ALLOWLIST === "true") {
    return true;
  }

  const normalizedHandle = handle.toLowerCase().replace(/^@/, "");
  return getAllowedHandles().has(normalizedHandle);
}

/**
 * Check whether an authenticated DID is allowed to raise new cairns.
 *
 * Supports:
 * - BYPASS_ALLOWLIST=true (allows all signed-in ATProto accounts)
 * - Mock user in local mock mode
 * - Immutable DIDs via ALLOWED_DIDS env var + hardcoded ALLOWED_DIDS
 * - Bidirectionally-verified handles via ALLOWED_HANDLES env var + hardcoded ALLOWED_HANDLES
 */
export async function canRaiseCairn(did: string): Promise<boolean> {
  if (!did) {
    return false;
  }

  if (process.env.BYPASS_ALLOWLIST === "true") {
    return true;
  }

  if (isMockMode() && did === MOCK_USER.did) {
    return true;
  }

  if (getAllowedDids().has(did)) {
    return true;
  }

  const { resolveDidToHandle } = await import("./pds");
  const verifiedHandle = await resolveDidToHandle(did);
  if (!verifiedHandle) {
    return false;
  }

  return isHandleAllowed(verifiedHandle);
}

/**
 * @deprecated Use `canRaiseCairn(did)` for raiser checks.
 */
export async function isDidAllowed(did: string): Promise<boolean> {
  return canRaiseCairn(did);
}
