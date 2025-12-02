import { IdResolver } from "@atproto/identity";
import { AtpAgent } from "@atproto/api";

const resolver = new IdResolver();

export async function resolveDidToHandle(did: string): Promise<string | null> {
  try {
    const didDoc = await resolver.did.resolve(did);
    if (!didDoc) return null;

    // The handle is in alsoKnownAs as at://handle
    const handleUri = didDoc.alsoKnownAs?.find((uri) => uri.startsWith("at://"));
    if (!handleUri) return null;

    return handleUri.replace("at://", "");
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
