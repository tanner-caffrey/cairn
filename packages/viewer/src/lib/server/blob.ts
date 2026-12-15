import { resolvePdsEndpoint } from './pds';
import type { RuntimeEnv } from './env';

/** Largest response read from a PDS. Cairn images are capped at 2 MB on upload. */
const MAX_BYTES = 4 * 1024 * 1024;
const TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;

const CID_RE = /^[a-zA-Z0-9]{8,128}$/;

export interface ImageBlob {
	type: string;
	bytes: Uint8Array;
}

function isDisallowedHostname(hostname: string): boolean {
	const h = hostname.toLowerCase();
	if (
		h === 'localhost' ||
		h.endsWith('.localhost') ||
		h.endsWith('.local') ||
		h === '0.0.0.0' ||
		h === '::1' ||
		h === '[::1]'
	) {
		return true;
	}
	// Block IPv4 private / loopback / link-local / metadata ranges
	const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
	if (ipv4) {
		const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
		if (
			a === 10 ||
			a === 127 ||
			a === 0 ||
			(a === 169 && b === 254) ||
			(a === 172 && b >= 16 && b <= 31) ||
			(a === 192 && b === 168) ||
			(a === 100 && b >= 64 && b <= 127)
		) {
			return true;
		}
	}
	return false;
}

function imageType(bytes: Uint8Array): string | null {
	const has = (sig: number[], at = 0) =>
		bytes.length >= at + sig.length && sig.every((v, i) => bytes[at + i] === v);

	if (has([0xff, 0xd8, 0xff])) return 'image/jpeg';
	if (has([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
	if (has([0x47, 0x49, 0x46, 0x38])) return 'image/gif';
	if (has([0x52, 0x49, 0x46, 0x46]) && has([0x57, 0x45, 0x42, 0x50], 8)) {
		return 'image/webp';
	}
	return null;
}

async function readBoundedBytes(res: Response): Promise<Uint8Array | null> {
	const contentLength = res.headers.get('content-length');
	if (contentLength && Number(contentLength) > MAX_BYTES) {
		return null;
	}
	if (!res.body) return null;

	const reader = res.body.getReader();
	const chunks: Uint8Array[] = [];
	let total = 0;

	while (true) {
		const { done, value } = await reader.read();
		if (done) break;
		if (!value) continue;
		total += value.byteLength;
		if (total > MAX_BYTES) {
			await reader.cancel().catch(() => {});
			return null;
		}
		chunks.push(value);
	}

	const out = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		out.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return out;
}

/**
 * Fetch an ATProto image blob safely from the DID's PDS using Web Fetch
 * (Cloudflare Workers compatible). Enforces HTTPS, blocks private/loopback hosts,
 * caps redirects and payload size, and sniffs real image magic bytes.
 */
export async function fetchImageBlob(
	did: string,
	cid: string,
	env?: RuntimeEnv | Partial<Env>
): Promise<ImageBlob | null> {
	if (!did || !CID_RE.test(cid)) return null;

	const signal = AbortSignal.timeout(TIMEOUT_MS);

	try {
		const pds = await resolvePdsEndpoint(did, env);
		if (!pds) return null;

		let currentUrl = `${pds}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(did)}&cid=${encodeURIComponent(cid)}`;

		for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
			const parsed = new URL(currentUrl);
			if (
				parsed.protocol !== 'https:' ||
				parsed.username ||
				parsed.password ||
				isDisallowedHostname(parsed.hostname)
			) {
				return null;
			}

			const res = await fetch(parsed.href, {
				redirect: 'manual',
				headers: { 'User-Agent': 'cairn.garden/0.2' },
				signal
			});

			if (res.status >= 300 && res.status < 400) {
				const loc = res.headers.get('location');
				if (!loc) return null;
				currentUrl = new URL(loc, parsed.href).href;
				continue;
			}

			if (res.status !== 200) return null;

			const bytes = await readBoundedBytes(res);
			if (!bytes) return null;

			const type = imageType(bytes);
			return type ? { type, bytes } : null;
		}
		return null;
	} catch {
		return null;
	}
}
