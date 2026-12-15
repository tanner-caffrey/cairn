import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { supportsSpaces } from '@cairn-garden/sdk';
import { canRaiseCairn } from '$lib/server/allowlist';
import { isSpacesEnabled } from '$lib/server/session';
import { isMockMode } from '$lib/server/mock-data';
import { resolveDidToHandle, resolvePdsEndpoint } from '$lib/server/pds';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.session) {
		throw redirect(303, '/login');
	}

	const did = locals.session.did;
	const [allowed, handle, spacesSupported] = await Promise.all([
		canRaiseCairn(did, locals.runtimeEnv),
		locals.session.handle
			? Promise.resolve(locals.session.handle)
			: resolveDidToHandle(did, locals.runtimeEnv, locals.db).then((h) => h || did),
		(async () => {
			if (isMockMode(locals.runtimeEnv)) return true;
			if (!isSpacesEnabled(locals.runtimeEnv)) return false;
			const pdsUrl = await resolvePdsEndpoint(did, locals.runtimeEnv, locals.db);
			return pdsUrl ? supportsSpaces(pdsUrl) : false;
		})()
	]);

	return {
		canRaise: allowed,
		spacesSupported,
		userIdentifier: handle
	};
};
