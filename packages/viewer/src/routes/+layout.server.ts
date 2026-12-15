import type { LayoutServerLoad } from './$types';
import { isAdminDid } from '$lib/server/allowlist';
import { isMockMode } from '$lib/server/mock-data';

export const load: LayoutServerLoad = async ({ locals }) => {
	const session = locals.session
		? {
				...locals.session,
				isAdmin: isAdminDid(locals.session.did, locals.runtimeEnv)
			}
		: null;

	return {
		session,
		isMockMode: isMockMode(locals.runtimeEnv)
	};
};
