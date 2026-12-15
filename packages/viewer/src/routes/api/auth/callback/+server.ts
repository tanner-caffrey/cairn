import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getOAuthClient } from '$lib/server/oauth';
import { setSessionCookie } from '$lib/server/session';
import { resolveDidToHandle } from '$lib/server/pds';

function extractSafeReturnTo(stateParam: string | null): string {
	if (!stateParam) return '/journal';
	try {
		const parsed = JSON.parse(stateParam) as { returnTo?: unknown };
		if (
			typeof parsed.returnTo === 'string' &&
			parsed.returnTo.startsWith('/') &&
			!parsed.returnTo.startsWith('//')
		) {
			return parsed.returnTo;
		}
	} catch {
		// OAuth state may be a plain opaque string
	}
	return '/journal';
}

export const GET: RequestHandler = async ({ url, cookies, locals }) => {
	const oauthError = url.searchParams.get('error');
	if (oauthError) {
		const desc = url.searchParams.get('error_description') || oauthError;
		console.error('OAuth callback returned error:', oauthError, desc);
		throw redirect(302, `/login?error=${encodeURIComponent(desc)}`);
	}

	let destination = '/journal';
	try {
		const client = getOAuthClient(url.origin, locals.runtimeEnv, locals.db);
		// Any ATProto account can sign in to visit cairns, leave tokens, and carry charms.
		const session = await client.callback(url.searchParams);
		const verifiedHandle =
			(await resolveDidToHandle(session.did, locals.runtimeEnv, locals.db)) || undefined;
		await setSessionCookie(
			cookies,
			session.did,
			url.origin,
			locals.runtimeEnv,
			verifiedHandle
		);
		destination = extractSafeReturnTo(url.searchParams.get('state'));
	} catch (error) {
		const cause =
			error instanceof Error && 'cause' in error
				? (error as Error & { cause?: unknown }).cause
				: undefined;
		console.error('OAuth callback failed:', {
			message: error instanceof Error ? error.message : String(error),
			cause: cause instanceof Error ? cause.message : cause
		});
		throw redirect(302, '/login?error=callback_failed');
	}

	throw redirect(302, destination);
};
