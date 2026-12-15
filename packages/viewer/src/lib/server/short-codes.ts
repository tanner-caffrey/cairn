import type { D1Database } from '@cloudflare/workers-types';
import { getStore, type StoredShortCode } from './store';

const CHARSET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const CODE_LENGTH = 8;

export const RESERVED_CODES = new Set([
	'admin',
	'api',
	'about',
	'login',
	'logout',
	'dashboard',
	'settings',
	'help',
	'new',
	'raise',
	'plant',
	'journal',
	'offline'
]);

export interface ShortCodeData {
	cairnUri: string;
	creatorDid: string;
	creatorHandle: string;
	cairnName: string;
	createdAt: string;
}

export interface CreateShortCodeParams {
	cairnUri: string;
	creatorDid: string;
	creatorHandle: string;
	cairnName: string;
}

/**
 * Generate a random 8-character short code using Web Crypto.
 */
export function generateShortCode(length: number = CODE_LENGTH): string {
	const bytes = new Uint8Array(length);
	crypto.getRandomValues(bytes);
	let code = '';
	for (let i = 0; i < length; i++) {
		code += CHARSET[bytes[i] % CHARSET.length];
	}
	return code;
}

export async function isCodeAvailable(
	code: string,
	db?: D1Database
): Promise<boolean> {
	if (RESERVED_CODES.has(code.toLowerCase())) {
		return false;
	}
	const existing = await getStore(db).getShortCode(code);
	return existing === null;
}

export async function generateUniqueShortCode(
	maxAttempts = 10,
	db?: D1Database
): Promise<string> {
	for (let i = 0; i < maxAttempts; i++) {
		const code = generateShortCode();
		if (await isCodeAvailable(code, db)) {
			return code;
		}
	}
	throw new Error('Failed to generate unique short code');
}

export async function lookupShortCode(
	code: string,
	db?: D1Database
): Promise<ShortCodeData | null> {
	if (!code || RESERVED_CODES.has(code.toLowerCase())) {
		return null;
	}
	const row = await getStore(db).getShortCode(code);
	if (!row) return null;
	return {
		cairnUri: row.cairnUri,
		creatorDid: row.creatorDid,
		creatorHandle: row.creatorHandle,
		cairnName: row.cairnName,
		createdAt: row.createdAt
	};
}

export async function lookupShortCodeByUri(
	cairnUri: string,
	db?: D1Database
): Promise<string | null> {
	const row = await getStore(db).getShortCodeByUri(cairnUri);
	return row?.code ?? null;
}

export async function deleteShortCode(code: string, db?: D1Database): Promise<void> {
	await getStore(db).deleteShortCode(code);
}

export async function deleteShortCodeForCairn(
	cairnUri: string,
	db?: D1Database
): Promise<void> {
	await getStore(db).deleteShortCodeByUri(cairnUri);
}

/**
 * Return the existing short code for a cairn URI, or create and persist a new one.
 */
export async function getOrCreateShortCodeForCairn(
	params: CreateShortCodeParams,
	db?: D1Database
): Promise<string> {
	const store = getStore(db);
	const existing = await store.getShortCodeByUri(params.cairnUri);
	if (existing) {
		return existing.code;
	}

	const code = await generateUniqueShortCode(10, db);
	const row: StoredShortCode = {
		code,
		cairnUri: params.cairnUri,
		creatorDid: params.creatorDid,
		creatorHandle: params.creatorHandle,
		cairnName: params.cairnName,
		createdAt: new Date().toISOString()
	};
	await store.putShortCode(row);
	return code;
}

export const createShortCodeForCairn = getOrCreateShortCodeForCairn;
