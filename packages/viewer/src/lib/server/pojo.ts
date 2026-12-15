/**
 * Convert arbitrary data (including hydrated ATProto `BlobRef` / `CID` class instances)
 * into plain JSON objects so SvelteKit's `devalue` serializer never rejects non-POJOs.
 *
 * `BlobRef.prototype.toJSON()` produces `{ $type: 'blob', ref: { $link: '<cid>' }, mimeType, size }`,
 * which works directly with `$lib/blob.ts`'s `getBlobCid()`.
 */
export function toPlainData<T>(value: T): T {
	if (value === undefined || value === null) return value;
	return JSON.parse(JSON.stringify(value)) as T;
}
