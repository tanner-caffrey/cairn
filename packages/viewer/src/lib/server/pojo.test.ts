import { describe, it, expect, vi, afterEach } from 'vitest';
import { stringify as devalueStringify } from 'devalue';
import { BlobRef } from '@atproto/api';
import { CID } from 'multiformats/cid';
import { CairnAgent } from '@cairn-garden/sdk';
import { toPlainData } from './pojo';
import { createPublicPdsAgent } from './pds';
import { getBlobCid, getBlobRefProxyUrl } from '$lib/blob';

const SAMPLE_CID_STR = 'bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku';

describe('POJO serialization & lightweight public PDS reads', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('normalizes hydrated @atproto/api BlobRef/CID instances for devalue.stringify and getBlobCid', () => {
		const cid = CID.parse(SAMPLE_CID_STR);
		const hydratedBlob = new BlobRef(cid, 'image/png', 4096);

		const hydratedPayload = {
			raisedCairns: [
				{
					uri: 'at://did:plc:abc123/garden.cairn.definition/shrine',
					cid: 'bafyreiblah',
					value: {
						$type: 'garden.cairn.definition',
						name: 'shrine',
						title: 'Shrine',
						imagery: hydratedBlob,
						createdAt: '2026-12-15T00:00:00.000Z'
					}
				}
			]
		};

		// Raw hydrated BlobRef fails SvelteKit's devalue serializer
		expect(() => devalueStringify(hydratedPayload)).toThrow(/non-POJOs/i);

		// Normalized payload serializes cleanly through devalue AND preserves CID for getBlobCid
		const plain = toPlainData(hydratedPayload);
		expect(() => devalueStringify(plain)).not.toThrow();

		const normalizedBlob = plain.raisedCairns[0].value.imagery as unknown as Record<
			string,
			unknown
		>;
		expect(normalizedBlob).toEqual({
			$type: 'blob',
			ref: { $link: SAMPLE_CID_STR },
			mimeType: 'image/png',
			size: 4096
		});
		expect(getBlobCid(normalizedBlob)).toBe(SAMPLE_CID_STR);
		expect(getBlobRefProxyUrl('did:plc:abc123', normalizedBlob)).toBe(
			`/api/blob/did%3Aplc%3Aabc123/${SAMPLE_CID_STR}`
		);
	});

	it('CairnAgent normalizes hydrated BlobRef records returned by AtpAgent', async () => {
		const cid = CID.parse(SAMPLE_CID_STR);
		const hydratedBlob = new BlobRef(cid, 'image/jpeg', 2048);

		const fakeAtpAgent = {
			did: 'did:plc:abc123',
			com: {
				atproto: {
					repo: {
						listRecords: vi.fn().mockResolvedValue({
							data: {
								records: [
									{
										uri: 'at://did:plc:abc123/garden.cairn.definition/1',
										cid: 'cid1',
										value: {
											$type: 'garden.cairn.definition',
											name: 'shrine',
											title: 'Shrine',
											imagery: hydratedBlob,
											createdAt: '2026-12-15T00:00:00.000Z'
										}
									}
								]
							}
						})
					}
				}
			}
		};

		const cairnAgent = new CairnAgent({ agent: fakeAtpAgent as never });
		const res = await cairnAgent.listCairns('did:plc:abc123');
		expect(() => devalueStringify(res)).not.toThrow();
		expect(getBlobCid(res.records[0].value.imagery)).toBe(SAMPLE_CID_STR);
	});

	it('createPublicPdsAgent performs pure fetch XRPC reads returning devalue-safe POJOs', async () => {
		const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes('com.atproto.repo.listRecords')) {
				return new Response(
					JSON.stringify({
						records: [
							{
								uri: 'at://did:plc:gwyn/garden.cairn.definition/abc',
								cid: 'cid-abc',
								value: {
									$type: 'garden.cairn.definition',
									name: 'placeholder',
									title: 'Placeholder',
									imagery: {
										$type: 'blob',
										ref: { $link: SAMPLE_CID_STR },
										mimeType: 'image/webp',
										size: 1234
									},
									createdAt: '2026-12-15T00:00:00.000Z'
								}
							}
						]
					}),
					{ status: 200, headers: { 'Content-Type': 'application/json' } }
				);
			}
			if (url.includes('com.atproto.repo.getRecord')) {
				return new Response(
					JSON.stringify({ error: 'RecordNotFound', message: 'Could not locate record' }),
					{ status: 400, headers: { 'Content-Type': 'application/json' } }
				);
			}
			return new Response('{}', { status: 404 });
		});

		const agent = createPublicPdsAgent('https://on.gwynnie.gay');
		const cairnAgent = new CairnAgent({ agent, did: 'did:plc:gwyn' });

		const list = await cairnAgent.listCairns('did:plc:gwyn');
		expect(list.records).toHaveLength(1);
		expect(() => devalueStringify(list)).not.toThrow();
		expect(getBlobCid(list.records[0].value.imagery)).toBe(SAMPLE_CID_STR);

		// RecordNotFound returns null cleanly
		expect(await cairnAgent.getCharm()).toBeNull();
		expect(fetchSpy).toHaveBeenCalledTimes(2);
	});
});
