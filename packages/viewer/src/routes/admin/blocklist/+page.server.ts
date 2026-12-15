import type { PageServerLoad } from './$types';
import { isAdminDid } from '$lib/server/allowlist';
import { listBlockedItems, listReports } from '$lib/server/blocklist';

export const load: PageServerLoad = async ({ locals }) => {
	const session = locals.session;

	if (!session || !isAdminDid(session.did, locals.runtimeEnv)) {
		return {
			authorized: false as const,
			isLoggedIn: Boolean(session),
			blocked: [],
			reports: []
		};
	}

	const [blocked, reports] = await Promise.all([
		listBlockedItems(locals.db),
		listReports(undefined, locals.db)
	]);

	return {
		authorized: true as const,
		isLoggedIn: true,
		blocked,
		reports
	};
};
