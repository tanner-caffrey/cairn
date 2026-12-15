import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import {
	CairnAgent,
	parseAtUri,
	type CairnRecord,
	type CircleMember
} from '@cairn-garden/sdk';
import { getAuthenticatedAgent, isSpacesEnabled } from '$lib/server/session';
import { getAgentForHandle, resolveDidToHandle } from '$lib/server/pds';
import { getBlobRefProxyUrl } from '$lib/blob';
import {
	isMockMode,
	MOCK_USER,
	resolveMockDidToHandle,
	resolveMockHandleToDid
} from '$lib/server/mock-data';
import { getMockCairnAgent } from '$lib/server/mock-agent';
import { toPlainData } from '$lib/server/pojo';

async function loadCairn(
	handle: string,
	cairnName: string,
	runtimeEnv: App.Locals['runtimeEnv'],
	db?: App.Locals['db']
): Promise<CairnRecord | null> {
	if (isMockMode(runtimeEnv) && resolveMockHandleToDid(handle)) {
		const mockAgent = getMockCairnAgent();
		const found = await mockAgent.getCairn(handle, cairnName);
		if (found) return found;
		if (resolveMockHandleToDid(handle) === MOCK_USER.did) {
			const circleMatch = mockAgent
				.listCircleCairns()
				.find((c) => c.value.name === cairnName);
			if (circleMatch) return circleMatch;
		}
		return null;
	}

	const agent = await getAgentForHandle(handle, runtimeEnv, db);
	if (!agent) return null;

	const cairnAgent = new CairnAgent({ agent });
	try {
		return await cairnAgent.getCairn(handle, cairnName);
	} catch {
		return null;
	}
}

export const load: PageServerLoad = async (event) => {
	const { params, locals } = event;
	if (!locals.session) {
		throw redirect(303, '/login');
	}

	const decodedHandle = decodeURIComponent(params.handle);
	const decodedCairnName = decodeURIComponent(params.cairn);

	const cairn = await loadCairn(
		decodedHandle,
		decodedCairnName,
		locals.runtimeEnv,
		locals.db
	);

	if (!cairn) {
		throw error(404, 'Cairn not found');
	}

	let creatorDid: string;
	try {
		creatorDid = parseAtUri(cairn.uri).repo;
	} catch {
		creatorDid =
			(cairn.uri.startsWith('at:space/')
				? cairn.uri.split('/')[1]
				: cairn.uri.split('/')[2]) || '';
	}

	if (locals.session.did !== creatorDid) {
		throw error(403, 'Only the cairn keeper can edit settings');
	}

	const spacesActive = isSpacesEnabled(locals.runtimeEnv);
	const needsAuthForCircle =
		spacesActive && cairn.value.visibility === 'private' && Boolean(cairn.value.spaceUri);
	const auth = needsAuthForCircle ? await getAuthenticatedAgent(event) : null;
	const spacesSupported = auth?.spacesSupported ?? false;

	let circleMembers: Array<CircleMember & { handle?: string }> = [];
	if (
		cairn.value.visibility === 'private' &&
		cairn.value.spaceUri &&
		auth &&
		spacesSupported
	) {
		try {
			const rawMembers = await auth.cairnAgent.listCircleMembers(cairn.value.spaceUri);
			circleMembers = await Promise.all(
				rawMembers.map(async (m) => ({
					...m,
					handle: isMockMode(locals.runtimeEnv)
						? (resolveMockDidToHandle(m.did) ?? m.did)
						: ((await resolveDidToHandle(m.did, locals.runtimeEnv, locals.db)) ?? m.did)
				}))
			);
		} catch {
			circleMembers = [];
		}
	}

	const existingImageUrl = cairn.value.imagery
		? getBlobRefProxyUrl(creatorDid, cairn.value.imagery)
		: null;

	return toPlainData({
		handle: decodedHandle,
		cairnName: decodedCairnName,
		cairn,
		creatorDid,
		spacesSupported,
		circleMembers,
		existingImageUrl
	});
};
