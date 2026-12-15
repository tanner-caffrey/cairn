import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { isMockMode } from '$lib/server/mock-data';

export const load: PageServerLoad = async ({ locals, url }) => {
	const mockAvailable = isMockMode(locals.runtimeEnv);

	if (locals.session && !locals.session.isMock) {
		throw redirect(302, '/journal');
	}

	return {
		mockAvailable,
		errorParam: url.searchParams.get('error')
	};
};
