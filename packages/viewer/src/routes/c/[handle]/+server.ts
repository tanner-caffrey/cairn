import { json, redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { lookupShortCode, RESERVED_CODES } from '$lib/server/short-codes';
import { resolveDidToHandle } from '$lib/server/pds';

export const GET: RequestHandler = async ({ params, locals }) => {
	const code = (params.handle || '').trim();
	if (!code || RESERVED_CODES.has(code.toLowerCase())) {
		return json({ error: 'Not found' }, { status: 404 });
	}

	const data = await lookupShortCode(code, locals.db);
	if (!data) {
		return json({ error: 'Short code not found' }, { status: 404 });
	}

	const resolvedHandle =
		(await resolveDidToHandle(data.creatorDid, locals.runtimeEnv)) || data.creatorDid;

	throw redirect(
		302,
		`/c/${encodeURIComponent(resolvedHandle)}/${encodeURIComponent(data.cairnName)}`
	);
};
