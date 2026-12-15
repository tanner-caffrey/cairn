import type { D1Database } from '@cloudflare/workers-types';
import {
	getStore,
	type ReportStatus,
	type StoredBlockedItem,
	type StoredReport
} from './store';

export type BlockedItem = StoredBlockedItem;
export type CairnReport = StoredReport;
export type { ReportStatus };

export interface AddBlockedItemInput {
	type: 'cairn' | 'creator';
	target: string;
	reason: string;
	reportedBy?: string;
	blockedBy: string;
}

export interface CreateReportInput {
	targetType: 'cairn' | 'creator' | 'token';
	target: string;
	reason: string;
	details?: string;
	reporterDid?: string;
}

function generateId(prefix: string): string {
	const bytes = new Uint8Array(8);
	crypto.getRandomValues(bytes);
	const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
	return `${prefix}_${hex}`;
}

export async function isCairnBlocked(
	cairnUri: string,
	creatorDid: string,
	db?: D1Database
): Promise<boolean> {
	return getStore(db).isTargetBlocked([cairnUri, creatorDid]);
}

export async function isCreatorBlocked(
	did: string,
	db?: D1Database
): Promise<boolean> {
	if (!did) return false;
	return getStore(db).isTargetBlocked([did]);
}

export async function listBlockedItems(db?: D1Database): Promise<BlockedItem[]> {
	return getStore(db).listBlockedItems();
}

export async function addBlockedItem(
	input: AddBlockedItemInput,
	db?: D1Database
): Promise<BlockedItem> {
	const item: BlockedItem = {
		id: generateId('blk'),
		type: input.type,
		target: input.target.trim(),
		reason: input.reason.trim(),
		reportedBy: input.reportedBy?.trim() || undefined,
		blockedAt: new Date().toISOString(),
		blockedBy: input.blockedBy
	};
	return getStore(db).insertBlockedItem(item);
}

export async function removeBlockedItem(
	id: string,
	db?: D1Database
): Promise<boolean> {
	return getStore(db).deleteBlockedItem(id);
}

export async function createReport(
	input: CreateReportInput,
	db?: D1Database
): Promise<CairnReport> {
	const report: CairnReport = {
		id: generateId('rpt'),
		targetType: input.targetType,
		target: input.target.trim(),
		reason: input.reason.trim(),
		details: input.details?.trim() || undefined,
		reporterDid: input.reporterDid || undefined,
		status: 'open',
		createdAt: new Date().toISOString()
	};
	return getStore(db).insertReport(report);
}

export async function listReports(
	status?: ReportStatus,
	db?: D1Database
): Promise<CairnReport[]> {
	return getStore(db).listReports(status);
}

export async function resolveReport(
	id: string,
	adminDid: string,
	status: ReportStatus,
	db?: D1Database
): Promise<CairnReport | null> {
	return getStore(db).updateReportStatus(id, adminDid, status);
}
