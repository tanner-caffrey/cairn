/**
 * User allowlist configuration.
 * Add handles here to grant access to the app.
 */
const ALLOWED_HANDLES = [
  "gwynnie.gay",
];

/**
 * Check if a handle is on the allowlist.
 * Also checks ALLOWED_HANDLES env var (comma-separated) for additional handles.
 * Set BYPASS_ALLOWLIST=true to allow all users.
 */
export function isHandleAllowed(handle: string): boolean {
  if (process.env.BYPASS_ALLOWLIST === "true") {
    return true;
  }

  const normalizedHandle = handle.toLowerCase().replace(/^@/, "");

  // Check hardcoded list
  if (ALLOWED_HANDLES.map(h => h.toLowerCase()).includes(normalizedHandle)) {
    return true;
  }

  // Check env var for additional handles
  const envHandles = process.env.ALLOWED_HANDLES?.split(",").map(h => h.trim().toLowerCase()) ?? [];
  if (envHandles.includes(normalizedHandle)) {
    return true;
  }

  return false;
}

/**
 * Check if a DID belongs to an allowed user.
 * This requires resolving the DID to a handle first.
 */
export async function isDidAllowed(did: string): Promise<boolean> {
  // Import dynamically to avoid circular deps
  const { resolveDidToHandle } = await import("./pds");

  const handle = await resolveDidToHandle(did);
  if (!handle) {
    return false;
  }

  return isHandleAllowed(handle);
}
