import { describe, it, expect, beforeEach } from 'vitest';
import { resetMemoryStore } from './store';
import {
	RESERVED_CODES,
	deleteShortCodeForCairn,
	getOrCreateShortCodeForCairn,
	isCodeAvailable,
	lookupShortCode,
	lookupShortCodeByUri
} from './short-codes';

describe('short-codes', () => {
	beforeEach(() => {
		resetMemoryStore();
	});

	it('reserves core route paths', async () => {
		for (const reserved of ['raise', 'plant', 'journal', 'admin', 'about', 'login', 'offline']) {
			expect(RESERVED_CODES.has(reserved)).toBe(true);
			expect(await isCodeAvailable(reserved)).toBe(false);
		}
	});

	it('creates, reuses, looks up, and deletes short codes by cairn URI', async () => {
		const params = {
			cairnUri: 'at://did:plc:mock1/garden.cairn.definition/forest',
			creatorDid: 'did:plc:mock1',
			creatorHandle: 'pilgrim.test',
			cairnName: 'forest'
		};

		const code1 = await getOrCreateShortCodeForCairn(params);
		expect(code1).toHaveLength(8);

		const code2 = await getOrCreateShortCodeForCairn(params);
		expect(code2).toBe(code1);

		const lookedUp = await lookupShortCode(code1);
		expect(lookedUp?.cairnUri).toBe(params.cairnUri);
		expect(lookedUp?.cairnName).toBe('forest');
		expect(await lookupShortCodeByUri(params.cairnUri)).toBe(code1);

		await deleteShortCodeForCairn(params.cairnUri);
		expect(await lookupShortCode(code1)).toBeNull();
		expect(await lookupShortCodeByUri(params.cairnUri)).toBeNull();
	});
});
