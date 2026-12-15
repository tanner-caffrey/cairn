import type { Handle } from '@sveltejs/kit';
import { getRuntimeEnv } from '$lib/server/env';
import { getSession } from '$lib/server/session';

export const handle: Handle = async ({ event, resolve }) => {
	const runtimeEnv = getRuntimeEnv(event.platform?.env);
	const db = event.platform?.env?.DB;

	event.locals.runtimeEnv = runtimeEnv;
	event.locals.db = db;
	event.locals.session = await getSession(event);

	return resolve(event);
};
