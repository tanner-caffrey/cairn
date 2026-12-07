import https from "node:https";
import { isUnicastIp, unicastLookup } from "@atproto-labs/fetch-node";

/** Largest response read from a PDS. Cairn images are capped at 2 MB on upload. */
const MAX_BYTES = 4 * 1024 * 1024;
const TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;

const DID_PLC = /^did:plc:[a-z2-7]{24}$/;
const DID_WEB = /^did:web:[a-z0-9-]+(\.[a-z0-9-]+)+$/; // hostname only: no port, no path
const CID = /^[a-zA-Z0-9]{8,128}$/;

export interface ImageBlob {
  type: string;
  bytes: Uint8Array;
}

/**
 * Fetch a blob from the PDS that hosts `did`. Returns it only if its bytes are
 * a JPEG, PNG, GIF or WebP. The type the PDS reports is ignored.
 *
 * `did` and `cid` come straight from the URL, and the DID's owner controls
 * every server contacted here, so nothing in a response is trusted.
 */
export async function fetchImageBlob(did: string, cid: string): Promise<ImageBlob | null> {
  if (!CID.test(cid)) return null;

  // One deadline for the whole lookup, however many requests it takes.
  const signal = AbortSignal.timeout(TIMEOUT_MS);

  try {
    const pds = await resolvePds(did, signal);
    if (!pds) return null;

    let url = `${pds}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(did)}&cid=${encodeURIComponent(cid)}`;

    // Redirects are followed by hand so every hop gets the same checks.
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const res = await publicGet(url, signal);
      if (!res) return null;

      if (res.status >= 300 && res.status < 400 && res.location) {
        url = new URL(res.location, url).href;
        continue;
      }
      if (res.status !== 200) return null;

      const type = imageType(res.body);
      return type ? { type, bytes: res.body } : null;
    }
    return null;
  } catch {
    return null;
  }
}

/** Origin of the PDS named in the DID document, if it is an https URL. */
async function resolvePds(did: string, signal: AbortSignal): Promise<string | null> {
  let docUrl: string;
  if (DID_PLC.test(did)) {
    docUrl = `https://plc.directory/${did}`;
  } else if (DID_WEB.test(did)) {
    docUrl = `https://${did.slice("did:web:".length)}/.well-known/did.json`;
  } else {
    return null;
  }

  const res = await publicGet(docUrl, signal);
  if (!res || res.status !== 200) return null;

  const doc = JSON.parse(res.body.toString("utf8"));
  const services: unknown = doc?.service;
  if (doc?.id !== did || !Array.isArray(services)) return null;

  const endpoint = services.find(
    (s) => s?.type === "AtprotoPersonalDataServer"
  )?.serviceEndpoint;
  if (typeof endpoint !== "string") return null;

  const url = new URL(endpoint);
  return url.protocol === "https:" ? url.origin : null;
}

interface Reply {
  status: number;
  location?: string;
  body: Buffer;
}

/**
 * GET from a public https server. Resolves null on any failure, for anything
 * but https, for bodies over MAX_BYTES, and for hosts on private, loopback or
 * link-local addresses.
 *
 * This uses node:https with its own lookup instead of fetch, so the address
 * check runs on the connection that is actually made.
 */
function publicGet(target: string, signal: AbortSignal): Promise<Reply | null> {
  return new Promise((resolve) => {
    const url = new URL(target);
    if (url.protocol !== "https:" || url.username || url.password) {
      return resolve(null);
    }
    // The lookup below is skipped when the host is already an IP address.
    if (isUnicastIp(url.hostname) === false) {
      return resolve(null);
    }

    const req = https.get(
      url,
      { agent: false, lookup: unicastLookup, signal },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BYTES) {
            req.destroy();
            resolve(null);
          } else {
            chunks.push(chunk);
          }
        });
        res.on("end", () =>
          resolve({
            status: res.statusCode ?? 0,
            location: res.headers.location,
            body: Buffer.concat(chunks),
          })
        );
        res.on("error", () => resolve(null));
        res.on("close", () => resolve(null)); // cut off before "end"
      }
    );
    req.on("error", () => resolve(null));
  });
}

/** Image type from the file's first bytes, or null if it is not one we serve. */
function imageType(bytes: Uint8Array): string | null {
  const has = (signature: number[], at = 0) =>
    signature.every((value, i) => bytes[at + i] === value);

  if (has([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (has([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (has([0x47, 0x49, 0x46, 0x38])) return "image/gif"; // "GIF8"
  if (has([0x52, 0x49, 0x46, 0x46]) && has([0x57, 0x45, 0x42, 0x50], 8)) {
    return "image/webp"; // "RIFF" .... "WEBP"
  }
  return null;
}
