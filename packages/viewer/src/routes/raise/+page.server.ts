import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { canRaiseCairn } from '$lib/server/allowlist';
import { getAuthenticatedAgent } from '$lib/server/session';
import { resolveDidToHandle } from '$lib/server/pds';

export const load: PageServerLoad = async (event) => {
	const { locals } = event;
	if (!locals.session) {
		throw redirect(303, '/login');
	}

	const [allowed, auth] = await Promise.all([
		canRaiseCairn(locals.session.did, locals.runtimeEnv),
		getAuthenticatedAgent(event)
	]);

	const handle =
		locals.session.handle ||
		auth?.handle ||
		(await resolveDidToHandle(locals.session.did, locals.runtimeEnv)) ||
		locals.session.did;

	return {
		canRaise: allowed,
		spacesSupported: auth?.spacesSupported ?? false,
		userIdentifier: handle
	};
};
