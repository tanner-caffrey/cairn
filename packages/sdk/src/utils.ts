/**
 * Construct a URL for a blob reference.
 * If useProxy is true, returns a relative URL to the blob proxy endpoint.
 * Otherwise falls back to Bluesky CDN (only works for Bluesky-hosted blobs).
 */
export function getBlobUrl(
  did: string,
  cid: string,
  options?: { useProxy?: boolean; size?: 'thumbnail' | 'fullsize' }
): string {
  const { useProxy = false, size = 'fullsize' } = options || {}

  if (useProxy) {
    return `/api/blob/${encodeURIComponent(did)}/${encodeURIComponent(cid)}`
  }

  const sizePrefix = size === 'thumbnail' ? 'feed_thumbnail' : 'feed_fullsize'
  return `https://cdn.bsky.app/img/${sizePrefix}/plain/${did}/${cid}@jpeg`
}

/**
 * Extract CID string from a blob reference.
 * Handles multiple ATProto blob ref formats, including CID class instances.
 */
export function getCidFromBlobRef(blobRef: unknown): string | undefined {
  if (!blobRef || typeof blobRef !== 'object') return undefined

  const blob = blobRef as Record<string, unknown>

  // Format: { ref: CID } or { ref: { $link: "cid" } }
  if (blob.ref) {
    const ref = blob.ref
    // CID class instance - has toString() method
    if (typeof ref === 'object' && ref !== null && typeof (ref as { toString?: unknown }).toString === 'function') {
      const str = (ref as { toString: () => string }).toString()
      // CID.toString() returns the CID string directly
      if (str && !str.startsWith('[object')) return str
    }
    // Plain object with $link
    if (typeof ref === 'object' && ref !== null) {
      const refObj = ref as Record<string, unknown>
      if (typeof refObj.$link === 'string') return refObj.$link
    }
  }

  // Format: { cid: "cid" }
  if (typeof blob.cid === 'string') return blob.cid

  // Format: { $link: "cid" } (direct link)
  if (typeof blob.$link === 'string') return blob.$link

  return undefined
}
