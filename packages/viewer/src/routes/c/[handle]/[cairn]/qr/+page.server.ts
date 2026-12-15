import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { CairnAgent, parseAtUri, type CairnRecord } from '@cairn-garden/sdk';
import { getAgentForHandle } from '$lib/server/pds';
import { getOrCreateShortCodeForCairn } from '$lib/server/short-codes';
import {
	isMockMode,
	MOCK_USER,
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

export const load: PageServerLoad = async ({ params, locals, url }) => {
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

	const isCreator = locals.session?.did === creatorDid;
	if (cairn.value.visibility !== 'public' && !isCreator) {
		throw error(403, 'QR sharing is only available to the cairn keeper for non-public cairns');
	}

	const shortCode = await getOrCreateShortCodeForCairn(
		{
			cairnUri: cairn.uri,
			creatorDid,
			creatorHandle: decodedHandle,
			cairnName: cairn.value.name
		},
		locals.db
	);

	const origin = url.origin;
	const shortUrl = `${origin}/c/${encodeURIComponent(shortCode)}`;
	const permanentUrl = `${origin}/c/${encodeURIComponent(creatorDid)}/${encodeURIComponent(cairn.value.name)}`;

	return toPlainData({
		handle: decodedHandle,
		cairnName: decodedCairnName,
		title: cairn.value.title,
		shortCode,
		shortUrl,
		permanentUrl,
		isCreator
	});
};
