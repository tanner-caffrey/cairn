import { describe, it, expect, beforeEach } from 'vitest';
import { resetMemoryStore } from './store';
import { getPassiveViewCount, recordPassiveView } from './counts';

describe('counts (privacy-preserving passive views)', () => {
	beforeEach(() => {
		resetMemoryStore();
	});

	it('deduplicates views per viewer within 24 hours and increments for distinct viewers', async () => {
		const uri = 'at://did:plc:creator/garden.cairn.definition/shrine';
		const env = { VIEW_COUNT_SALT: 'test-salt-123' };

		expect(await getPassiveViewCount(uri)).toBe(0);

		expect(await recordPassiveView(uri, 'did:plc:viewer-a', env)).toBe(true);
		expect(await getPassiveViewCount(uri)).toBe(1);

		// Same viewer again within 24h is deduplicated
		expect(await recordPassiveView(uri, 'did:plc:viewer-a', env)).toBe(false);
		expect(await getPassiveViewCount(uri)).toBe(1);

		// Different viewer increments
		expect(await recordPassiveView(uri, 'did:plc:viewer-b', env)).toBe(true);
		expect(await getPassiveViewCount(uri)).toBe(2);
	});
});
