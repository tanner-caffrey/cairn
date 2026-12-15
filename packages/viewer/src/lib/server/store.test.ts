import { describe, it, expect, beforeEach } from 'vitest';
import { getStore, resetMemoryStore } from './store';

describe('CairnStore (memory fallback)', () => {
	beforeEach(() => {
		resetMemoryStore();
	});

	it('stores, retrieves, expires, and deletes KV entries', async () => {
		const store = getStore();
		await store.kvSet('test:key', { hello: 'world' }, 60);
		expect(await store.kvGet<{ hello: string }>('test:key')).toEqual({
			hello: 'world'
		});

		await store.kvSet('test:expired', { old: true }, -1);
		expect(await store.kvGet('test:expired')).toBeUndefined();

		await store.kvDel('test:key');
		expect(await store.kvGet('test:key')).toBeUndefined();
	});

	it('acquires and safely releases locks with token verification', async () => {
		const store = getStore();
		const token1 = await store.acquireLock('did:plc:abc', 30);
		expect(token1).toBeTruthy();

		// Second acquisition fails while held
		const token2 = await store.acquireLock('did:plc:abc', 30);
		expect(token2).toBeNull();

		// Releasing with wrong token does not release the lock
		await store.releaseLock('did:plc:abc', 'wrong-token');
		expect(await store.acquireLock('did:plc:abc', 30)).toBeNull();

		// Releasing with matching token frees the lock
		await store.releaseLock('did:plc:abc', token1!);
		const token3 = await store.acquireLock('did:plc:abc', 30);
		expect(token3).toBeTruthy();
	});

	it('indexes and removes discovery cairns, tokens, and visits', async () => {
		const store = getStore();
		const uri = 'at://did:plc:test123/garden.cairn.definition/abc';

		await store.upsertCairnSummary({
			uri,
			did: 'did:plc:test123',
			handle: 'test.bsky.social',
			name: 'moss-stone',
			title: 'Moss Stone',
			visibility: 'public',
			createdAt: new Date().toISOString(),
			updatedAt: new Date().toISOString()
		});

		expect((await store.getCairnSummary(uri))?.title).toBe('Moss Stone');
		expect((await store.listPublicCairnSummaries()).length).toBe(1);

		await store.addDiscoveryToken('at://did:plc:v1/garden.cairn.token/1', uri);
		await store.addDiscoveryVisit('at://did:plc:v1/garden.cairn.visit/1', uri);
		expect(await store.listDiscoveryTokenUris(uri)).toHaveLength(1);
		expect(await store.listDiscoveryVisitUris(uri)).toHaveLength(1);

		await store.deleteCairnSummary(uri);
		expect(await store.getCairnSummary(uri)).toBeNull();
		expect(await store.listDiscoveryTokenUris(uri)).toHaveLength(0);
	});
});
