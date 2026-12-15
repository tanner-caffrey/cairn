import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { parseAtUri } from '@cairn-garden/sdk';
import { getAuthenticatedAgent } from '$lib/server/session';
import { resolveDidToHandle, resolveHandleToDid } from '$lib/server/pds';

function verifySpaceAuthority(spaceUri: string, callerDid: string): { ok: true } | { ok: false; status: number; error: string } {
	if (!spaceUri || !spaceUri.startsWith('at:space/')) {
		return { ok: false, status: 400, error: 'A valid at:space/... spaceUri is required' };
	}
	try {
		const parsed = parseAtUri(spaceUri);
		if (!parsed.isSpace) {
			return { ok: false, status: 400, error: 'A valid at:space/... spaceUri is required' };
		}
		if (parsed.authority !== callerDid) {
			return {
				ok: false,
				status: 403,
				error: 'Only the cairn raiser can manage Circle members'
			};
		}
		return { ok: true };
	} catch {
		return { ok: false, status: 400, error: 'Invalid spaceUri' };
	}
}

export const GET: RequestHandler = async (event) => {
	const auth = await getAuthenticatedAgent(event);
	if (!auth) {
		return json({ error: 'Not authenticated' }, { status: 401 });
	}

	const spaceUri = event.url.searchParams.get('spaceUri')?.trim() ?? '';
	const check = verifySpaceAuthority(spaceUri, auth.did);
	if (!check.ok) {
		return json({ error: check.error }, { status: check.status });
	}

	if (!auth.spacesSupported) {
		return json({ error: 'ATProto Spaces is not supported by your PDS' }, { status: 400 });
	}

	try {
		const rawMembers = await auth.cairnAgent.listCircleMembers(spaceUri);
		const members = await Promise.all(
			rawMembers.map(async (m) => ({
				...m,
				handle: (await resolveDidToHandle(m.did, event.locals.runtimeEnv)) ?? m.did
			}))
		);
		return json({ success: true, members });
	} catch (error) {
		console.error('List circle members error:', error);
		return json({ error: 'Failed to list Circle members' }, { status: 500 });
	}
};

export const POST: RequestHandler = async (event) => {
	const auth = await getAuthenticatedAgent(event);
	if (!auth) {
		return json({ error: 'Not authenticated' }, { status: 401 });
	}

	if (!auth.spacesSupported) {
		return json({ error: 'ATProto Spaces is not supported by your PDS' }, { status: 400 });
	}

	try {
		const body = (await event.request.json()) as {
			spaceUri?: unknown;
			member?: unknown;
			did?: unknown;
			read?: boolean;
			write?: boolean;
		};

		const spaceUri = typeof body.spaceUri === 'string' ? body.spaceUri.trim() : '';
		const check = verifySpaceAuthority(spaceUri, auth.did);
		if (!check.ok) {
			return json({ error: check.error }, { status: check.status });
		}

		const rawMember =
			typeof body.member === 'string'
				? body.member.trim()
				: typeof body.did === 'string'
					? body.did.trim()
					: '';
		if (!rawMember) {
			return json({ error: 'Member handle or DID is required' }, { status: 400 });
		}

		const resolvedDid = await resolveHandleToDid(rawMember, event.locals.runtimeEnv);
		if (!resolvedDid) {
			return json({ error: `Could not resolve ATProto account "${rawMember}"` }, { status: 400 });
		}

		if (resolvedDid === auth.did) {
			return json({ error: 'You already own this Circle cairn' }, { status: 400 });
		}

		await auth.cairnAgent.addCircleMember(spaceUri, resolvedDid, {
			read: body.read ?? true,
			write: body.write ?? true
		});

		const rawMembers = await auth.cairnAgent.listCircleMembers(spaceUri);
		const members = await Promise.all(
			rawMembers.map(async (m) => ({
				...m,
				handle: (await resolveDidToHandle(m.did, event.locals.runtimeEnv)) ?? m.did
			}))
		);

		return json({ success: true, members });
	} catch (error) {
		console.error('Add circle member error:', error);
		return json({ error: 'Failed to add Circle member' }, { status: 500 });
	}
};

export const DELETE: RequestHandler = async (event) => {
	const auth = await getAuthenticatedAgent(event);
	if (!auth) {
		return json({ error: 'Not authenticated' }, { status: 401 });
	}

	if (!auth.spacesSupported) {
		return json({ error: 'ATProto Spaces is not supported by your PDS' }, { status: 400 });
	}

	try {
		const body = (await event.request.json()) as {
			spaceUri?: unknown;
			did?: unknown;
		};

		const spaceUri = typeof body.spaceUri === 'string' ? body.spaceUri.trim() : '';
		const check = verifySpaceAuthority(spaceUri, auth.did);
		if (!check.ok) {
			return json({ error: check.error }, { status: check.status });
		}

		const memberDid = typeof body.did === 'string' ? body.did.trim() : '';
		if (!memberDid || !memberDid.startsWith('did:')) {
			return json({ error: 'A valid member DID is required' }, { status: 400 });
		}

		await auth.cairnAgent.removeCircleMember(spaceUri, memberDid);

		const rawMembers = await auth.cairnAgent.listCircleMembers(spaceUri);
		const members = await Promise.all(
			rawMembers.map(async (m) => ({
				...m,
				handle: (await resolveDidToHandle(m.did, event.locals.runtimeEnv)) ?? m.did
			}))
		);

		return json({ success: true, members });
	} catch (error) {
		console.error('Remove circle member error:', error);
		return json({ error: 'Failed to remove Circle member' }, { status: 500 });
	}
};
