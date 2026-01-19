/**
 * Construct a CDN URL for a blob reference.
 * ATProto serves blobs via a CDN with resizing options.
 */
export function getBlobUrl(
  did: string,
  cid: string,
  size: 'thumbnail' | 'fullsize' = 'fullsize'
): string {
  const sizePrefix = size === 'thumbnail' ? 'feed_thumbnail' : 'feed_fullsize'
  return `https://cdn.bsky.app/img/${sizePrefix}/plain/${did}/${cid}@jpeg`
}

/**
 * Extract CID string from a blob reference.
 */
export function getCidFromBlobRef(blobRef: { ref: { $link: string } }): string {
  return blobRef.ref.$link
}
