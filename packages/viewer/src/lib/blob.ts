import type { BlobRef } from '@cairn-garden/sdk';

/**
 * Extract the CID string from an ATProto BlobRef (handles both raw JSON
 * `{ ref: { $link } }` and CID class instances with `.toString()`).
 */
export function getBlobCid(blob: BlobRef | Record<string, unknown> | undefined | null): string | null {
	if (!blob || typeof blob !== 'object') return null;
	const ref = (blob as { ref?: unknown }).ref;
	if (!ref) return null;
	if (typeof ref === 'string') return ref;
	if (typeof ref === 'object' && ref !== null) {
		const link = (ref as { $link?: unknown }).$link;
		if (typeof link === 'string' && link.length > 0) return link;
		if (typeof (ref as { toString?: () => string }).toString === 'function') {
			const str = (ref as { toString: () => string }).toString();
			if (str && str !== '[object Object]') return str;
		}
	}
	return null;
}

/**
 * Build the Cairn viewer's safe image proxy URL for an ATProto blob.
 */
export function getBlobProxyUrl(did: string, cid: string): string {
	return `/api/blob/${encodeURIComponent(did)}/${encodeURIComponent(cid)}`;
}

/**
 * Build a safe image proxy URL directly from a DID and BlobRef, or null if invalid.
 */
export function getBlobRefProxyUrl(
	did: string,
	blob: BlobRef | Record<string, unknown> | undefined | null
): string | null {
	const cid = getBlobCid(blob);
	if (!did || !cid) return null;
	return getBlobProxyUrl(did, cid);
}
