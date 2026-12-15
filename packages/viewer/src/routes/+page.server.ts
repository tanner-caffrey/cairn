import type { PageServerLoad } from './$types';
import type { CairnRecord, CharmRecord, VisitRecord } from '@cairn-garden/sdk';
import {
	getAuthenticatedAgent,
	getPublicCairnAgent,
	isSpacesEnabled
} from '$lib/server/session';
import {
	listDiscoverableCairns,
	resolveCairnSummary,
	type CairnSummary
} from '$lib/server/discovery';
import { didToWordSeed, type TrailMarkerInput } from '$lib/trail';
import { toPlainData } from '$lib/server/pojo';

export const load: PageServerLoad = async (event) => {
	const { locals } = event;
	const session = locals.session;

	if (!session) {
		return {
			authenticated: false as const
		};
	}

	// Use fast public PDS reads (zero OAuth/DPoP CPU overhead) unless Spaces are enabled.
	const auth = isSpacesEnabled(locals.runtimeEnv)
		? await getAuthenticatedAgent(event)
		: await getPublicCairnAgent(
				session.did,
				locals.runtimeEnv,
				locals.db,
				session.handle
			);
	const cairnAgent = auth?.cairnAgent ?? null;
	const spacesSupported = auth?.spacesSupported ?? false;
	const userDid = auth?.did ?? session.did;
	const ownHandle = auth?.handle || session.handle || userDid;

	const emptyCairns: { records: CairnRecord[] } = { records: [] };
	const emptyVisits: { records: VisitRecord[] } = { records: [] };
	const emptyPrivateVisits: VisitRecord[] = [];
	const emptyDiscoverable: CairnSummary[] = [];

	const [cairns, publicVisits, privateVisits, publicCharm, privateCharm, discoverable] =
		await Promise.all([
			cairnAgent
				? cairnAgent.listCairns(userDid, { limit: 50 }).catch(() => emptyCairns)
				: Promise.resolve(emptyCairns),
			cairnAgent
				? cairnAgent.getVisits({ limit: 50 }).catch(() => emptyVisits)
				: Promise.resolve(emptyVisits),
			cairnAgent && spacesSupported
				? cairnAgent.listPrivateVisits().catch(() => emptyPrivateVisits)
				: Promise.resolve(emptyPrivateVisits),
			cairnAgent
				? cairnAgent.getCharm().catch(() => null as CharmRecord | null)
				: Promise.resolve(null as CharmRecord | null),
			cairnAgent && spacesSupported
				? cairnAgent.getPrivateCharm().catch(() => null as CharmRecord | null)
				: Promise.resolve(null as CharmRecord | null),
			listDiscoverableCairns(50, locals.runtimeEnv, locals.db).catch(
				() => emptyDiscoverable
			)
		] as const);

	// User's own raised cairns
	const ownMarkers: TrailMarkerInput[] = cairns.records.map((r) => ({
		uri: r.uri,
		title: r.value.title,
		href: `/c/${ownHandle}/${r.value.name}`,
		kind: 'mine',
		handle: ownHandle,
		name: r.value.name,
		lastActivity: r.value.createdAt
	}));

	// Deduplicate visited cairns (public + private Journal Space visits), excluding own cairns
	const ownUris = new Set(cairns.records.map((r) => r.uri));
	const visitedCairnUris = new Map<string, string>();
	for (const visit of [...publicVisits.records, ...privateVisits]) {
		const cairnUri = visit.value.cairn;
		if (!cairnUri || ownUris.has(cairnUri)) continue;
		const existing = visitedCairnUris.get(cairnUri);
		if (!existing || visit.value.createdAt > existing) {
			visitedCairnUris.set(cairnUri, visit.value.createdAt);
		}
	}

	// Resolve visited cairn summaries so markers link to /c/[handle]/[name] with real titles
	const resolvedVisits = await Promise.all(
		Array.from(visitedCairnUris.entries()).map(async ([cairnUri, lastVisit]) => {
			const summary = await resolveCairnSummary(
				cairnUri,
				locals.runtimeEnv,
				locals.db
			).catch(() => null);
			if (!summary) return null;
			return {
				uri: summary.uri,
				title: summary.title,
				href: `/c/${summary.handle}/${summary.name}`,
				kind: 'visited' as const,
				handle: summary.handle,
				name: summary.name,
				lastActivity: lastVisit
			};
		})
	);

	const visitedMarkers: TrailMarkerInput[] = resolvedVisits.filter(
		(m): m is NonNullable<typeof m> => m !== null
	);

	// Discoverable cairns across the network (already blocklist-filtered, excluding own & visited)
	const discoverableMarkers: TrailMarkerInput[] = discoverable
		.filter((c) => !ownUris.has(c.uri) && !visitedCairnUris.has(c.uri))
		.map((c) => ({
			uri: c.uri,
			title: c.title,
			href: `/c/${c.handle}/${c.name}`,
			kind: 'discoverable',
			handle: c.handle,
			name: c.name,
			lastActivity: c.createdAt
		}));

	const activeCharm = privateCharm ?? publicCharm;
	const currentCharm = activeCharm?.value.content
		? {
				symbol: activeCharm.value.content.symbol || '✦',
				text: activeCharm.value.content.text || 'A charm'
			}
		: null;

	const defaultSeed = didToWordSeed(userDid);

	return toPlainData({
		authenticated: true as const,
		ownMarkers,
		visitedMarkers,
		discoverableMarkers,
		currentCharm,
		defaultSeed
	});
};
