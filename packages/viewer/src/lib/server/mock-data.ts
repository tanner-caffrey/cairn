import {
	buildJournalSpaceUri,
	type CairnRecord,
	type CharmRecord,
	type CircleMember,
	type HistoryRecord,
	type PrivateTokenRecord,
	type TokenDisplayRecord,
	type TokenRecord,
	type VisitRecord
} from '@cairn-garden/sdk';
import { getRuntimeEnv, type RuntimeEnv } from './env';

export const MOCK_USER = {
	did: 'did:plc:mock-user-123',
	handle: 'pilgrim.test'
} as const;

export const MOCK_OTHER_USERS = [
	{
		did: 'did:plc:mock-wanderer-456',
		handle: 'fern.test'
	},
	{
		did: 'did:plc:mock-keeper-789',
		handle: 'moss.test'
	}
] as const;

export const MOCK_USERS = [MOCK_USER, ...MOCK_OTHER_USERS] as const;

export function resolveMockDidToHandle(did: string): string | null {
	return MOCK_USERS.find((u) => u.did === did)?.handle ?? null;
}

export function resolveMockHandleToDid(handleOrDid: string): string | null {
	if (handleOrDid.startsWith('did:')) {
		return MOCK_USERS.find((u) => u.did === handleOrDid)?.did ?? null;
	}
	const normalized = handleOrDid.toLowerCase().replace(/^@/, '');
	return MOCK_USERS.find((u) => u.handle === normalized)?.did ?? null;
}

const yesterday = new Date(Date.now() - 86_400_000).toISOString();
const threeDaysAgo = new Date(Date.now() - 3 * 86_400_000).toISOString();
const lastWeek = new Date(Date.now() - 604_800_000).toISOString();

export const MOCK_PRIVATE_TOKENS_SPACE_URI = `at:space/${MOCK_USER.did}/garden.cairn.privateTokens/3lf9privtokens1`;
export const MOCK_CIRCLE_SPACE_URI = `at:space/${MOCK_USER.did}/garden.cairn.space/3lf9circleshrine`;
export const MOCK_JOURNAL_SPACE_URI = buildJournalSpaceUri(MOCK_USER.did);

export const MOCK_CAIRNS: CairnRecord[] = [
	{
		uri: `at://${MOCK_USER.did}/garden.cairn.definition/forest-shrine`,
		cid: 'mock-cid-1',
		value: {
			$type: 'garden.cairn.definition',
			name: 'forest-shrine',
			title: 'Forest Shrine',
			description:
				'A quiet place among the digital trees. Leave your intentions here.',
			tags: ['contemplative', 'sacred'],
			visibility: 'public',
			allowPrivateTokens: true,
			privateTokensSpaceUri: MOCK_PRIVATE_TOKENS_SPACE_URI,
			moderation: { mode: 'review' },
			charmConfig: {
				enabled: true,
				trigger: 'on-visit',
				text: 'May the forest guide your path',
				symbol: '🌲'
			},
			tokenConfig: {
				defaultSymbol: 'leaf',
				allowText: true,
				allowImage: false,
				allowLink: false,
				visitorChoosesSymbol: true
			},
			theme: { preset: 'trail-dark' },
			createdAt: lastWeek
		}
	},
	{
		uri: `at://${MOCK_USER.did}/garden.cairn.definition/memory-well`,
		cid: 'mock-cid-2',
		value: {
			$type: 'garden.cairn.definition',
			name: 'memory-well',
			title: 'Memory Well',
			description:
				'A place to remember those who have passed. Drop a memory into the well.',
			tags: ['memorial'],
			visibility: 'public',
			moderation: { mode: 'open' },
			charmConfig: {
				enabled: true,
				trigger: 'on-token',
				text: 'Their light lives on through you',
				symbol: '🕯️'
			},
			tokenConfig: {
				defaultSymbol: 'candle',
				allowText: true,
				allowImage: false,
				allowLink: true,
				visitorChoosesSymbol: true
			},
			theme: { preset: 'twilight' },
			createdAt: lastWeek
		}
	},
	{
		uri: `at://${MOCK_USER.did}/garden.cairn.definition/gratitude-altar`,
		cid: 'mock-cid-3',
		value: {
			$type: 'garden.cairn.definition',
			name: 'gratitude-altar',
			title: 'Gratitude Altar',
			description: 'Leave a token of thanks. What are you grateful for today?',
			tags: ['personal', 'contemplative'],
			visibility: 'public',
			moderation: { mode: 'review' },
			charmConfig: {
				enabled: true,
				trigger: 'on-either',
				text: 'Gratitude multiplies what you have',
				symbol: '🌿'
			},
			tokenConfig: {
				defaultSymbol: 'flower',
				allowText: true,
				allowImage: true,
				allowLink: true,
				visitorChoosesSymbol: true
			},
			theme: { preset: 'hearth' },
			createdAt: yesterday
		}
	}
];

/**
 * Cairns raised by other mock handles using realistic TID rkeys so dev mode
 * exercises cross-repo URI resolution, visited Trail markers, and discovery.
 */
export const MOCK_DISCOVERABLE_CAIRNS: CairnRecord[] = [
	{
		uri: `at://${MOCK_OTHER_USERS[0].did}/garden.cairn.definition/3lf5k2m8x4q2a`,
		cid: 'mock-cid-ridge-overlook',
		value: {
			$type: 'garden.cairn.definition',
			name: 'ridge-overlook',
			title: 'Ridge Overlook',
			description:
				'Where the pine trail opens onto the valley. Pause and leave a stone.',
			tags: ['trail', 'overlook'],
			visibility: 'public',
			moderation: { mode: 'open' },
			charmConfig: {
				enabled: true,
				trigger: 'on-visit',
				text: 'Carry the quiet of the ridge with you',
				symbol: '⛰️'
			},
			tokenConfig: {
				defaultSymbol: 'stone',
				allowText: true,
				allowImage: false,
				allowLink: false,
				visitorChoosesSymbol: true
			},
			theme: { preset: 'forest' },
			createdAt: lastWeek
		}
	},
	{
		uri: `at://${MOCK_OTHER_USERS[1].did}/garden.cairn.definition/3lf6p9n3y7r5b`,
		cid: 'mock-cid-tide-pool',
		value: {
			$type: 'garden.cairn.definition',
			name: 'tide-pool',
			title: 'Tide Pool',
			description: 'A low-tide hollow for passing thoughts and small offerings.',
			tags: ['water', 'contemplative'],
			visibility: 'public',
			moderation: { mode: 'review' },
			charmConfig: {
				enabled: true,
				trigger: 'on-token',
				text: 'Return when the tide turns',
				symbol: '🐚'
			},
			tokenConfig: {
				defaultSymbol: 'stone',
				allowText: true,
				allowImage: false,
				allowLink: true,
				visitorChoosesSymbol: true
			},
			theme: { preset: 'quiet-light' },
			createdAt: threeDaysAgo
		}
	}
];

export const MOCK_ALL_CAIRNS: CairnRecord[] = [
	...MOCK_CAIRNS,
	...MOCK_DISCOVERABLE_CAIRNS
];

export const MOCK_CHARM: CharmRecord = {
	uri: `at://${MOCK_USER.did}/garden.cairn.charm/self`,
	cid: 'mock-charm-cid',
	value: {
		$type: 'garden.cairn.charm',
		cairn: MOCK_CAIRNS[0].uri,
		visit: `at://${MOCK_USER.did}/garden.cairn.visit/mock-visit-1`,
		content: {
			text: 'May the forest guide your path',
			symbol: '🌲'
		},
		receivedAt: yesterday
	}
};

export const MOCK_HISTORY: HistoryRecord[] = [
	{
		uri: `at://${MOCK_USER.did}/garden.cairn.history/2`,
		cid: 'mock-history-cid-2',
		value: {
			$type: 'garden.cairn.history',
			cairn: MOCK_DISCOVERABLE_CAIRNS[0].uri,
			content: {
				text: 'Carry the quiet of the ridge with you',
				symbol: '⛰️'
			},
			receivedAt: threeDaysAgo
		}
	},
	{
		uri: `at://${MOCK_USER.did}/garden.cairn.history/1`,
		cid: 'mock-history-cid-1',
		value: {
			$type: 'garden.cairn.history',
			cairn: MOCK_CAIRNS[1].uri,
			content: {
				text: 'Their light lives on through you',
				symbol: '🕯️'
			},
			receivedAt: lastWeek
		}
	}
];

export const MOCK_VISITS: VisitRecord[] = [
	{
		uri: `at://${MOCK_USER.did}/garden.cairn.visit/mock-visit-2`,
		cid: 'mock-visit-cid-2',
		value: {
			$type: 'garden.cairn.visit',
			cairn: MOCK_DISCOVERABLE_CAIRNS[0].uri,
			createdAt: threeDaysAgo
		}
	},
	{
		uri: `at://${MOCK_USER.did}/garden.cairn.visit/mock-visit-1`,
		cid: 'mock-visit-cid-1',
		value: {
			$type: 'garden.cairn.visit',
			cairn: MOCK_CAIRNS[0].uri,
			createdAt: yesterday
		}
	},
	{
		uri: `at://${MOCK_USER.did}/garden.cairn.visit/mock-visit-0`,
		cid: 'mock-visit-cid-0',
		value: {
			$type: 'garden.cairn.visit',
			cairn: MOCK_CAIRNS[1].uri,
			createdAt: lastWeek
		}
	}
];

export const MOCK_TOKENS: TokenRecord[] = [
	{
		uri: `at://${MOCK_USER.did}/garden.cairn.token/mock-token-2`,
		cid: 'mock-token-cid-2',
		value: {
			$type: 'garden.cairn.token',
			cairn: MOCK_DISCOVERABLE_CAIRNS[0].uri,
			visit: MOCK_VISITS[0].uri,
			content: { $type: 'symbol', symbol: 'stone' },
			createdAt: threeDaysAgo
		}
	},
	{
		uri: `at://${MOCK_USER.did}/garden.cairn.token/mock-token-1`,
		cid: 'mock-token-cid-1',
		value: {
			$type: 'garden.cairn.token',
			cairn: MOCK_CAIRNS[0].uri,
			visit: MOCK_VISITS[1].uri,
			content: { $type: 'text', text: 'Peace and clarity' },
			createdAt: yesterday
		}
	},
	{
		uri: `at://${MOCK_USER.did}/garden.cairn.token/mock-token-0`,
		cid: 'mock-token-cid-0',
		value: {
			$type: 'garden.cairn.token',
			cairn: MOCK_CAIRNS[1].uri,
			visit: MOCK_VISITS[2].uri,
			content: { $type: 'text', text: 'Remembering grandma today' },
			createdAt: lastWeek
		}
	}
];

export const MOCK_COMMUNITY_TOKENS: TokenRecord[] = [
	{
		uri: `at://${MOCK_OTHER_USERS[0].did}/garden.cairn.token/3lf7a1b2c3d4e`,
		cid: 'mock-community-token-cid-1',
		value: {
			$type: 'garden.cairn.token',
			cairn: MOCK_CAIRNS[0].uri,
			visit: `at://${MOCK_OTHER_USERS[0].did}/garden.cairn.visit/3lf7a1b2c3d4d`,
			content: { $type: 'text', text: 'Thank you for tending this clearing.' },
			createdAt: yesterday
		}
	},
	{
		uri: `at://${MOCK_OTHER_USERS[1].did}/garden.cairn.token/3lf8f5g6h7i8j`,
		cid: 'mock-community-token-cid-2',
		value: {
			$type: 'garden.cairn.token',
			cairn: MOCK_CAIRNS[0].uri,
			visit: `at://${MOCK_OTHER_USERS[1].did}/garden.cairn.visit/3lf8f5g6h7i8i`,
			content: { $type: 'symbol', symbol: 'leaf' },
			createdAt: threeDaysAgo
		}
	}
];

export const MOCK_TOKEN_DISPLAYS: TokenDisplayRecord[] = [
	{
		uri: `at://${MOCK_USER.did}/garden.cairn.tokenDisplay/mock-display-1`,
		cid: 'mock-display-cid-1',
		value: {
			$type: 'garden.cairn.tokenDisplay',
			cairn: MOCK_CAIRNS[0].uri,
			token: MOCK_TOKENS[1].uri,
			status: 'shown',
			updatedAt: yesterday
		}
	}
];

// --- Mock ATProto Spaces fixtures ---

export const MOCK_PRIVATE_VISITS: VisitRecord[] = [
	{
		uri: `${MOCK_JOURNAL_SPACE_URI}/garden.cairn.visit/mock-priv-visit-1`,
		cid: 'mock-priv-visit-cid-1',
		value: {
			$type: 'garden.cairn.visit',
			cairn: MOCK_DISCOVERABLE_CAIRNS[1].uri,
			reflection: 'Quiet morning by the water; felt grounded.',
			createdAt: yesterday
		}
	}
];

export const MOCK_PRIVATE_TOKENS: PrivateTokenRecord[] = [
	{
		uri: `${MOCK_PRIVATE_TOKENS_SPACE_URI}/garden.cairn.token/mock-priv-tok-1`,
		rkey: 'mock-priv-tok-1',
		cid: 'mock-priv-tok-cid-1',
		authorDid: MOCK_OTHER_USERS[0].did,
		spaceUri: MOCK_PRIVATE_TOKENS_SPACE_URI,
		value: {
			$type: 'garden.cairn.token',
			cairn: MOCK_CAIRNS[0].uri,
			visit: `at://${MOCK_OTHER_USERS[0].did}/garden.cairn.visit/3lf7a1b2c3d4d`,
			content: {
				$type: 'text',
				text: 'Private note for the keeper: this shrine meant a lot to me today.'
			},
			createdAt: yesterday
		}
	}
];

export const MOCK_CIRCLE_CAIRN: CairnRecord = {
	uri: `${MOCK_CIRCLE_SPACE_URI}/garden.cairn.definition/self`,
	cid: 'mock-circle-cid-1',
	value: {
		$type: 'garden.cairn.definition',
		name: 'family-hearth',
		title: 'Family Hearth',
		description: 'An invite-only Circle shrine shared with close family.',
		tags: ['circle', 'private'],
		visibility: 'private',
		spaceUri: MOCK_CIRCLE_SPACE_URI,
		allowPrivateTokens: true,
		moderation: { mode: 'open' },
		tokenConfig: {
			defaultSymbol: 'candle',
			allowText: true,
			allowImage: true,
			allowLink: true,
			visitorChoosesSymbol: true
		},
		theme: { preset: 'hearth' },
		createdAt: threeDaysAgo
	}
};

export const MOCK_CIRCLE_MEMBERS: CircleMember[] = [
	{ did: MOCK_OTHER_USERS[0].did, read: true, write: true }
];

export function isMockMode(env?: RuntimeEnv | Partial<Env>): boolean {
	const resolved = getRuntimeEnv(env);
	if (resolved.MOCK_MODE !== undefined) {
		return resolved.MOCK_MODE === 'true';
	}
	return resolved.NODE_ENV === 'development';
}
