import { describe, it, expect, beforeEach } from 'vitest';
import { resetMemoryStore } from './store';
import {
	addBlockedItem,
	createReport,
	isCairnBlocked,
	isCreatorBlocked,
	listBlockedItems,
	listReports,
	removeBlockedItem,
	resolveReport
} from './blocklist';
import { getCairnTokens, listDiscoverableCairns } from './discovery';
import { MOCK_CAIRNS, MOCK_DISCOVERABLE_CAIRNS, MOCK_OTHER_USERS, MOCK_USER } from './mock-data';

describe('blocklist & reports', () => {
	beforeEach(() => {
		resetMemoryStore();
	});

	it('blocks and unblocks cairns and creators', async () => {
		const cairnUri = 'at://did:plc:spammer/garden.cairn.definition/bad1';
		const creatorDid = 'did:plc:spammer';

		expect(await isCairnBlocked(cairnUri, creatorDid)).toBe(false);
		expect(await isCreatorBlocked(creatorDid)).toBe(false);

		const item = await addBlockedItem({
			type: 'cairn',
			target: cairnUri,
			reason: 'Spam',
			blockedBy: 'did:plc:admin'
		});

		expect(await isCairnBlocked(cairnUri, creatorDid)).toBe(true);
		expect(await isCreatorBlocked(creatorDid)).toBe(false);
		expect((await listBlockedItems()).length).toBe(1);

		expect(await removeBlockedItem(item.id)).toBe(true);
		expect(await isCairnBlocked(cairnUri, creatorDid)).toBe(false);

		await addBlockedItem({
			type: 'creator',
			target: creatorDid,
			reason: 'Abuse',
			blockedBy: 'did:plc:admin'
		});
		expect(await isCreatorBlocked(creatorDid)).toBe(true);
		expect(await isCairnBlocked(cairnUri, creatorDid)).toBe(true);
	});

	it('filters blocked cairns and creators out of listDiscoverableCairns', async () => {
		const env = { MOCK_MODE: 'true' };
		const before = await listDiscoverableCairns(50, env);
		const targetCairn = MOCK_DISCOVERABLE_CAIRNS[0];
		expect(before.some((c) => c.uri === targetCairn.uri)).toBe(true);

		await addBlockedItem({
			type: 'creator',
			target: MOCK_OTHER_USERS[0].did,
			reason: 'Test hide',
			blockedBy: 'did:plc:admin'
		});

		const after = await listDiscoverableCairns(50, env);
		expect(after.some((c) => c.uri === targetCairn.uri)).toBe(false);
	});

	it('creates, lists, and resolves user reports', async () => {
		const report = await createReport({
			targetType: 'cairn',
			target: 'at://did:plc:someone/garden.cairn.definition/abc',
			reason: 'Inappropriate content',
			details: 'Offensive text',
			reporterDid: 'did:plc:reporter'
		});

		expect(report.status).toBe('open');
		expect((await listReports('open')).length).toBe(1);

		const resolved = await resolveReport(report.id, 'did:plc:admin', 'resolved');
		expect(resolved?.status).toBe('resolved');
		expect(resolved?.resolvedBy).toBe('did:plc:admin');
		expect((await listReports('open')).length).toBe(0);
		expect((await listReports('resolved')).length).toBe(1);
	});

	it('buckets un-moderated tokens into shown[] in open mode and pending[] in review mode', async () => {
		const env = { MOCK_MODE: 'true' };
		const cairnUri = MOCK_CAIRNS[0].uri;

		const reviewResult = await getCairnTokens(cairnUri, MOCK_USER.did, 'review', null, {
			env
		});
		expect(reviewResult.pending.length).toBeGreaterThan(0);

		const openResult = await getCairnTokens(cairnUri, MOCK_USER.did, 'open', null, {
			env
		});
		expect(openResult.pending).toHaveLength(0);
		expect(openResult.shown.length).toBe(openResult.visible.length);
		expect(openResult.shown.length).toBeGreaterThan(reviewResult.shown.length);
	});
});
