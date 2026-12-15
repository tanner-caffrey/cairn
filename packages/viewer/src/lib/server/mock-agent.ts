import {
	buildJournalSpaceUri,
	tokenUriToRkey,
	type BlobRef,
	type CairnRecord,
	type CairnUserDataExport,
	type CharmRecord,
	type CircleCairnResult,
	type CircleMember,
	type CreateCairnInput,
	type HistoryRecord,
	type LeaveTokenInput,
	type ListRecordsResponse,
	type PrivateTokenRecord,
	type RecordPrivateVisitOptions,
	type TokenDisplayRecord,
	type TokenDisplayStatus,
	type TokenRecord,
	type UpdateCairnInput,
	type VisitRecord
} from '@cairn-garden/sdk';
import {
	MOCK_ALL_CAIRNS,
	MOCK_CHARM,
	MOCK_CIRCLE_CAIRN,
	MOCK_CIRCLE_MEMBERS,
	MOCK_CIRCLE_SPACE_URI,
	MOCK_COMMUNITY_TOKENS,
	MOCK_HISTORY,
	MOCK_JOURNAL_SPACE_URI,
	MOCK_PRIVATE_TOKENS,
	MOCK_PRIVATE_TOKENS_SPACE_URI,
	MOCK_PRIVATE_VISITS,
	MOCK_TOKEN_DISPLAYS,
	MOCK_TOKENS,
	MOCK_USER,
	MOCK_VISITS,
	resolveMockHandleToDid
} from './mock-data';

function nextMockRkey(prefix: string): string {
	return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export class MockCairnAgent {
	private cairns: CairnRecord[] = [...MOCK_ALL_CAIRNS];
	private charm: CharmRecord | null = MOCK_CHARM;
	private history: HistoryRecord[] = [...MOCK_HISTORY];
	private visits: VisitRecord[] = [...MOCK_VISITS];
	private tokens: TokenRecord[] = [...MOCK_TOKENS];
	private communityTokens: TokenRecord[] = [...MOCK_COMMUNITY_TOKENS];
	private tokenDisplays: TokenDisplayRecord[] = [...MOCK_TOKEN_DISPLAYS];

	// ATProto Spaces mock state
	private privateVisits: VisitRecord[] = [...MOCK_PRIVATE_VISITS];
	private privateCharm: CharmRecord | null = null;
	private privateCharmHistory: HistoryRecord[] = [];
	private privateTokenDisplays: TokenDisplayRecord[] = [];
	private privateTokensBySpace = new Map<string, PrivateTokenRecord[]>([
		[MOCK_PRIVATE_TOKENS_SPACE_URI, [...MOCK_PRIVATE_TOKENS]]
	]);
	private circleCairns = new Map<string, CairnRecord>([
		[MOCK_CIRCLE_SPACE_URI, MOCK_CIRCLE_CAIRN]
	]);
	private circleMembers = new Map<string, CircleMember[]>([
		[MOCK_CIRCLE_SPACE_URI, [...MOCK_CIRCLE_MEMBERS]]
	]);

	get did(): string {
		return MOCK_USER.did;
	}

	async getCairn(handleOrDid: string, name: string): Promise<CairnRecord | null> {
		const resolvedDid = resolveMockHandleToDid(handleOrDid);
		if (resolvedDid) {
			const cairn = this.cairns.find(
				(c) => c.uri.startsWith(`at://${resolvedDid}/`) && c.value.name === name
			);
			return cairn ?? null;
		}
		const cairn = this.cairns.find((c) => c.value.name === name);
		return cairn ?? null;
	}

	async getCairnByUri(uri: string): Promise<CairnRecord | null> {
		const cairn = this.cairns.find((c) => c.uri === uri);
		if (cairn) return cairn;
		if (uri.startsWith('at:space/')) {
			const spaceUri = uri.split('/').slice(0, 4).join('/');
			return this.circleCairns.get(spaceUri) ?? null;
		}
		return null;
	}

	async listCairns(
		handleOrDid: string,
		options?: { limit?: number; cursor?: string }
	): Promise<ListRecordsResponse<CairnRecord>> {
		const limit = options?.limit ?? 50;
		const resolvedDid = resolveMockHandleToDid(handleOrDid) ?? handleOrDid;
		const matching = this.cairns.filter((c) => c.uri.startsWith(`at://${resolvedDid}/`));
		return {
			records: matching.slice(0, limit),
			cursor: undefined
		};
	}

	/** Helper for mock-mode discovery & cross-repo resolution. */
	listAllCairns(): CairnRecord[] {
		return [...this.cairns];
	}

	/** Helper for mock-mode discovery of all tokens (own + community) for a cairn. */
	listTokensForCairn(cairnUri: string): TokenRecord[] {
		return [...this.tokens, ...this.communityTokens].filter(
			(t) => t.value.cairn === cairnUri
		);
	}

	/** Helper for mock-mode visit count of a cairn. */
	listVisitsForCairn(cairnUri: string): VisitRecord[] {
		return this.visits.filter((v) => v.value.cairn === cairnUri);
	}

	/** Helper to list all Circle cairns owned by mock user. */
	listCircleCairns(): CairnRecord[] {
		return Array.from(this.circleCairns.values());
	}

	async uploadImage(data: Uint8Array, mimeType: string): Promise<BlobRef> {
		return {
			$type: 'blob',
			ref: { $link: `mock-cid-${Date.now()}` },
			mimeType,
			size: data.length
		};
	}

	async createCairn(input: CreateCairnInput): Promise<CairnRecord> {
		const existing = this.cairns.find(
			(c) => c.uri.startsWith(`at://${MOCK_USER.did}/`) && c.value.name === input.name
		);
		if (existing) {
			throw new Error(`A cairn with name "${input.name}" already exists`);
		}

		const rkey = nextMockRkey('mock');
		const record: CairnRecord = {
			uri: `at://${MOCK_USER.did}/garden.cairn.definition/${rkey}`,
			cid: `mock-cid-${rkey}`,
			value: {
				$type: 'garden.cairn.definition',
				name: input.name,
				title: input.title,
				description: input.description,
				imagery: input.imagery,
				imageAlt: input.imageAlt,
				tags: input.tags,
				visibility: input.visibility,
				allowPrivateTokens: input.allowPrivateTokens,
				spaceUri: input.spaceUri,
				privateTokensSpaceUri: input.privateTokensSpaceUri,
				moderation: input.moderation,
				tokenConfig: input.tokenConfig,
				charmConfig: input.charmConfig,
				theme: input.theme,
				createdAt: new Date().toISOString()
			}
		};
		this.cairns.unshift(record);
		return record;
	}

	private isOwnedByMockUser(uri: string): boolean {
		return (
			uri.startsWith(`at://${MOCK_USER.did}/`) ||
			uri.startsWith(`at:space/${MOCK_USER.did}/`)
		);
	}

	async updateCairn(uri: string, input: UpdateCairnInput): Promise<CairnRecord> {
		if (!this.isOwnedByMockUser(uri)) {
			throw new Error('Cannot update cairn owned by another user');
		}

		const applyUpdate = (existing: CairnRecord): CairnRecord => ({
			uri: existing.uri,
			cid: `mock-cid-updated-${Date.now()}`,
			value: {
				...existing.value,
				title: input.title ?? existing.value.title,
				description: input.description ?? existing.value.description,
				imagery:
					input.imagery === null
						? undefined
						: (input.imagery ?? existing.value.imagery),
				imageAlt:
					input.imageAlt === null
						? undefined
						: (input.imageAlt ?? existing.value.imageAlt),
				tags: input.tags ?? existing.value.tags,
				visibility: input.visibility ?? existing.value.visibility,
				allowPrivateTokens: input.allowPrivateTokens ?? existing.value.allowPrivateTokens,
				spaceUri:
					input.spaceUri === null
						? undefined
						: (input.spaceUri ?? existing.value.spaceUri),
				privateTokensSpaceUri:
					input.privateTokensSpaceUri === null
						? undefined
						: (input.privateTokensSpaceUri ?? existing.value.privateTokensSpaceUri),
				moderation: input.moderation ?? existing.value.moderation,
				tokenConfig: input.tokenConfig ?? existing.value.tokenConfig,
				charmConfig: input.charmConfig ?? existing.value.charmConfig,
				theme: input.theme ?? existing.value.theme
			}
		});

		const index = this.cairns.findIndex((c) => c.uri === uri);
		if (index !== -1) {
			const updated = applyUpdate(this.cairns[index]);
			this.cairns[index] = updated;
			return updated;
		}

		if (uri.startsWith('at:space/')) {
			const spaceUri = uri.split('/').slice(0, 4).join('/');
			const existingCircle = this.circleCairns.get(spaceUri);
			if (existingCircle && existingCircle.uri === uri) {
				const updated = applyUpdate(existingCircle);
				this.circleCairns.set(spaceUri, updated);
				return updated;
			}
		}

		throw new Error('Cairn not found');
	}

	async deleteCairn(uri: string): Promise<void> {
		if (!this.isOwnedByMockUser(uri)) {
			throw new Error('Cannot delete cairn owned by another user');
		}
		const index = this.cairns.findIndex((c) => c.uri === uri);
		if (index !== -1) {
			this.cairns.splice(index, 1);
			return;
		}
		if (uri.startsWith('at:space/')) {
			const spaceUri = uri.split('/').slice(0, 4).join('/');
			if (this.circleCairns.delete(spaceUri)) {
				this.circleMembers.delete(spaceUri);
				return;
			}
		}
		throw new Error('Cairn not found');
	}

	async visit(cairnUri: string): Promise<VisitRecord> {
		const rkey = nextMockRkey('mock-visit');
		const record: VisitRecord = {
			uri: `at://${MOCK_USER.did}/garden.cairn.visit/${rkey}`,
			cid: `mock-cid-${rkey}`,
			value: {
				$type: 'garden.cairn.visit',
				cairn: cairnUri,
				createdAt: new Date().toISOString()
			}
		};
		this.visits.unshift(record);
		return record;
	}

	async leaveToken(
		cairnUri: string,
		visitUri: string,
		input: LeaveTokenInput = {}
	): Promise<TokenRecord> {
		const rkey = nextMockRkey('mock-token');
		const record: TokenRecord = {
			uri: `at://${MOCK_USER.did}/garden.cairn.token/${rkey}`,
			cid: `mock-cid-${rkey}`,
			value: {
				$type: 'garden.cairn.token',
				cairn: cairnUri,
				visit: visitUri,
				content: input.content,
				createdAt: new Date().toISOString()
			}
		};
		this.tokens.unshift(record);
		return record;
	}

	async acceptCharm(
		cairnUri: string,
		visitUri: string,
		charmContent: { text?: string; symbol?: string },
		tokenUri?: string
	): Promise<void> {
		if (this.charm) {
			this.history.unshift({
				uri: `at://${MOCK_USER.did}/garden.cairn.history/${nextMockRkey('hist')}`,
				cid: `mock-history-cid-${Date.now()}`,
				value: {
					$type: 'garden.cairn.history',
					cairn: this.charm.value.cairn,
					content: this.charm.value.content,
					receivedAt: this.charm.value.receivedAt
				}
			});
		}
		this.charm = {
			uri: `at://${MOCK_USER.did}/garden.cairn.charm/self`,
			cid: `mock-charm-cid-${Date.now()}`,
			value: {
				$type: 'garden.cairn.charm',
				cairn: cairnUri,
				visit: visitUri,
				token: tokenUri,
				content: {
					text: charmContent.text,
					symbol: charmContent.symbol
				},
				receivedAt: new Date().toISOString()
			}
		};
	}

	async setDownCharm(): Promise<void> {
		if (!this.charm) return;
		this.history.unshift({
			uri: `at://${MOCK_USER.did}/garden.cairn.history/${nextMockRkey('hist')}`,
			cid: `mock-history-cid-${Date.now()}`,
			value: {
				$type: 'garden.cairn.history',
				cairn: this.charm.value.cairn,
				content: this.charm.value.content,
				receivedAt: this.charm.value.receivedAt
			}
		});
		this.charm = null;
	}

	async getCharm(): Promise<CharmRecord | null> {
		return this.charm;
	}

	async getCharmHistory(options?: {
		limit?: number;
		cursor?: string;
	}): Promise<ListRecordsResponse<HistoryRecord>> {
		const limit = options?.limit ?? 50;
		return {
			records: this.history.slice(0, limit),
			cursor: undefined
		};
	}

	async setTokenDisplay(
		cairnUri: string,
		tokenUri: string,
		status: TokenDisplayStatus
	): Promise<TokenDisplayRecord> {
		if (!this.isOwnedByMockUser(cairnUri)) {
			throw new Error('Cannot moderate tokens on a cairn owned by another user');
		}
		const rkey = tokenUriToRkey(tokenUri);
		const uri = `at://${MOCK_USER.did}/garden.cairn.tokenDisplay/${rkey}`;
		const record: TokenDisplayRecord = {
			uri,
			cid: `mock-display-cid-${Date.now()}`,
			value: {
				$type: 'garden.cairn.tokenDisplay',
				cairn: cairnUri,
				token: tokenUri,
				status,
				updatedAt: new Date().toISOString()
			}
		};

		const existingIdx = this.tokenDisplays.findIndex((d) => d.value.token === tokenUri);
		if (existingIdx >= 0) {
			this.tokenDisplays[existingIdx] = record;
		} else {
			this.tokenDisplays.unshift(record);
		}

		return record;
	}

	async listTokenDisplays(
		handleOrDid: string,
		cairnUri?: string
	): Promise<TokenDisplayRecord[]> {
		const resolvedDid = resolveMockHandleToDid(handleOrDid) ?? handleOrDid;
		return this.tokenDisplays.filter(
			(d) =>
				d.uri.startsWith(`at://${resolvedDid}/`) &&
				(!cairnUri || d.value.cairn === cairnUri)
		);
	}

	async getVisits(options?: {
		limit?: number;
		cursor?: string;
	}): Promise<ListRecordsResponse<VisitRecord>> {
		const limit = options?.limit ?? 50;
		return {
			records: this.visits.slice(0, limit),
			cursor: undefined
		};
	}

	async getTokens(options?: {
		limit?: number;
		cursor?: string;
	}): Promise<ListRecordsResponse<TokenRecord>> {
		const limit = options?.limit ?? 50;
		return {
			records: this.tokens.slice(0, limit),
			cursor: undefined
		};
	}

	// --- ATProto Spaces 1: Personal Journal Space ---

	async recordPrivateVisit(
		cairnUri: string,
		options?: RecordPrivateVisitOptions
	): Promise<VisitRecord> {
		const rkey = nextMockRkey('priv-visit');
		const record: VisitRecord = {
			uri: `${MOCK_JOURNAL_SPACE_URI}/garden.cairn.visit/${rkey}`,
			cid: `mock-cid-${rkey}`,
			value: {
				$type: 'garden.cairn.visit',
				cairn: cairnUri,
				reflection: options?.reflection,
				createdAt: new Date().toISOString()
			}
		};
		this.privateVisits.unshift(record);
		return record;
	}

	async listPrivateVisits(): Promise<VisitRecord[]> {
		return [...this.privateVisits];
	}

	async acceptPrivateCharm(
		cairnUri: string,
		visitUri: string,
		charmConfig: { text?: string; symbol?: string },
		tokenUri?: string
	): Promise<void> {
		if (this.privateCharm) {
			this.privateCharmHistory.unshift({
				uri: `${MOCK_JOURNAL_SPACE_URI}/garden.cairn.history/${nextMockRkey('priv-hist')}`,
				cid: `mock-priv-hist-${Date.now()}`,
				value: {
					$type: 'garden.cairn.history',
					cairn: this.privateCharm.value.cairn,
					content: this.privateCharm.value.content,
					receivedAt: this.privateCharm.value.receivedAt
				}
			});
		}
		this.privateCharm = {
			uri: `${MOCK_JOURNAL_SPACE_URI}/garden.cairn.charm/self`,
			cid: `mock-priv-charm-${Date.now()}`,
			value: {
				$type: 'garden.cairn.charm',
				cairn: cairnUri,
				visit: visitUri,
				token: tokenUri,
				content: {
					text: charmConfig.text,
					symbol: charmConfig.symbol
				},
				receivedAt: new Date().toISOString()
			}
		};
	}

	async getPrivateCharm(): Promise<CharmRecord | null> {
		return this.privateCharm;
	}

	async setDownPrivateCharm(): Promise<void> {
		if (!this.privateCharm) return;
		this.privateCharmHistory.unshift({
			uri: `${MOCK_JOURNAL_SPACE_URI}/garden.cairn.history/${nextMockRkey('priv-hist')}`,
			cid: `mock-priv-hist-${Date.now()}`,
			value: {
				$type: 'garden.cairn.history',
				cairn: this.privateCharm.value.cairn,
				content: this.privateCharm.value.content,
				receivedAt: this.privateCharm.value.receivedAt
			}
		});
		this.privateCharm = null;
	}

	async getPrivateCharmHistory(): Promise<HistoryRecord[]> {
		return [...this.privateCharmHistory];
	}

	// --- ATProto Spaces 2: Private Creator Moderation Lists ---

	async setPrivateTokenDisplay(
		cairnUri: string,
		tokenUri: string,
		status: TokenDisplayStatus
	): Promise<TokenDisplayRecord> {
		if (!this.isOwnedByMockUser(cairnUri)) {
			throw new Error('Cannot moderate tokens for a cairn owned by another user');
		}
		const rkey = tokenUriToRkey(tokenUri);
		const record: TokenDisplayRecord = {
			uri: `${MOCK_JOURNAL_SPACE_URI}/garden.cairn.tokenDisplay/${rkey}`,
			cid: `mock-priv-display-${Date.now()}`,
			value: {
				$type: 'garden.cairn.tokenDisplay',
				cairn: cairnUri,
				token: tokenUri,
				status,
				updatedAt: new Date().toISOString()
			}
		};
		const idx = this.privateTokenDisplays.findIndex((d) => d.value.token === tokenUri);
		if (idx >= 0) {
			this.privateTokenDisplays[idx] = record;
		} else {
			this.privateTokenDisplays.unshift(record);
		}
		return record;
	}

	async listPrivateTokenDisplays(cairnUri?: string): Promise<TokenDisplayRecord[]> {
		return this.privateTokenDisplays.filter(
			(d) => !cairnUri || d.value.cairn === cairnUri
		);
	}

	// --- ATProto Spaces 3: Raiser-Only Private Tokens ---

	async createPrivateTokenSpace(cairnUri: string): Promise<string> {
		if (!this.isOwnedByMockUser(cairnUri)) {
			throw new Error('Cannot create private token space for a cairn owned by another user');
		}
		const skey = nextMockRkey('privtok');
		const spaceUri = `at:space/${MOCK_USER.did}/garden.cairn.privateTokens/${skey}`;
		this.privateTokensBySpace.set(spaceUri, []);
		return spaceUri;
	}

	async leavePrivateToken(
		spaceUri: string,
		cairnUri: string,
		content: Record<string, unknown>,
		visitUri?: string
	): Promise<PrivateTokenRecord> {
		const rkey = nextMockRkey('ptok');
		const record: PrivateTokenRecord = {
			uri: `${spaceUri}/garden.cairn.token/${rkey}`,
			rkey,
			cid: `mock-cid-${rkey}`,
			authorDid: MOCK_USER.did,
			spaceUri,
			value: {
				$type: 'garden.cairn.token',
				cairn: cairnUri,
				visit: visitUri ?? '',
				content,
				createdAt: new Date().toISOString()
			}
		};
		const list = this.privateTokensBySpace.get(spaceUri) ?? [];
		list.unshift(record);
		this.privateTokensBySpace.set(spaceUri, list);
		return record;
	}

	async listPrivateTokens(spaceUri: string): Promise<PrivateTokenRecord[]> {
		return [...(this.privateTokensBySpace.get(spaceUri) ?? [])];
	}

	// --- ATProto Spaces 4: Invite-Only / Circle Cairns ---

	async createCircleCairn(
		input: CreateCairnInput,
		memberDids: string[] = []
	): Promise<CircleCairnResult> {
		const skey = nextMockRkey('circle');
		const spaceUri = `at:space/${MOCK_USER.did}/garden.cairn.space/${skey}`;
		const cairn: CairnRecord = {
			uri: `${spaceUri}/garden.cairn.definition/self`,
			cid: `mock-circle-cid-${skey}`,
			value: {
				$type: 'garden.cairn.definition',
				name: input.name,
				title: input.title,
				description: input.description,
				imagery: input.imagery,
				imageAlt: input.imageAlt,
				tags: input.tags,
				visibility: 'private',
				spaceUri,
				allowPrivateTokens: input.allowPrivateTokens ?? true,
				moderation: input.moderation,
				tokenConfig: input.tokenConfig,
				charmConfig: input.charmConfig,
				theme: input.theme,
				createdAt: new Date().toISOString()
			}
		};
		const members: CircleMember[] = memberDids
			.filter((d) => d && d !== MOCK_USER.did)
			.map((did) => ({ did, read: true, write: true }));

		this.circleCairns.set(spaceUri, cairn);
		this.circleMembers.set(spaceUri, members);
		return { spaceUri, cairn, members };
	}

	async addCircleMember(
		spaceUri: string,
		did: string,
		permissions?: { read?: boolean; write?: boolean }
	): Promise<CircleMember> {
		const member: CircleMember = {
			did,
			read: permissions?.read ?? true,
			write: permissions?.write ?? true
		};
		const list = this.circleMembers.get(spaceUri) ?? [];
		const idx = list.findIndex((m) => m.did === did);
		if (idx >= 0) {
			list[idx] = member;
		} else {
			list.push(member);
		}
		this.circleMembers.set(spaceUri, list);
		return member;
	}

	async removeCircleMember(spaceUri: string, did: string): Promise<void> {
		const list = this.circleMembers.get(spaceUri) ?? [];
		this.circleMembers.set(
			spaceUri,
			list.filter((m) => m.did !== did)
		);
	}

	async listCircleMembers(spaceUri: string): Promise<CircleMember[]> {
		return [...(this.circleMembers.get(spaceUri) ?? [])];
	}

	async getCircleCairn(spaceUri: string): Promise<CairnRecord | null> {
		return this.circleCairns.get(spaceUri) ?? null;
	}

	// --- Full Portable User Data Export ---

	async exportUserData(): Promise<CairnUserDataExport> {
		const ownCairns = [
			...this.cairns.filter((c) => c.uri.startsWith(`at://${MOCK_USER.did}/`)),
			...Array.from(this.circleCairns.values())
		];
		return {
			exportedAt: new Date().toISOString(),
			did: MOCK_USER.did,
			cairns: ownCairns,
			visits: [...this.visits],
			tokens: [...this.tokens],
			charm: this.charm,
			charmHistory: [...this.history],
			tokenDisplays: [...this.tokenDisplays],
			spacesSupported: true,
			privateData: {
				journalSpaceUri: buildJournalSpaceUri(MOCK_USER.did),
				visits: [...this.privateVisits],
				charm: this.privateCharm,
				charmHistory: [...this.privateCharmHistory],
				tokenDisplays: [...this.privateTokenDisplays]
			}
		};
	}
}

const globalForMock = globalThis as unknown as {
	__cairnMockAgent?: MockCairnAgent;
};

export function getMockCairnAgent(): MockCairnAgent {
	if (!globalForMock.__cairnMockAgent) {
		globalForMock.__cairnMockAgent = new MockCairnAgent();
	}
	return globalForMock.__cairnMockAgent;
}

export function resetMockCairnAgent(): void {
	globalForMock.__cairnMockAgent = undefined;
}
