import {
  tokenUriToRkey,
  type CairnRecord,
  type CharmRecord,
  type HistoryRecord,
  type VisitRecord,
  type TokenRecord,
  type TokenDisplayRecord,
  type TokenDisplayStatus,
  type ListRecordsResponse,
  type CreateCairnInput,
  type UpdateCairnInput,
  type LeaveTokenInput,
  type BlobRef,
} from "@cairn-garden/sdk";
import {
  MOCK_USER,
  MOCK_ALL_CAIRNS,
  MOCK_CHARM,
  MOCK_HISTORY,
  MOCK_VISITS,
  MOCK_TOKENS,
  MOCK_COMMUNITY_TOKENS,
  MOCK_TOKEN_DISPLAYS,
  resolveMockHandleToDid,
} from "./mock-data";

export class MockCairnAgent {
  private cairns: CairnRecord[] = [...MOCK_ALL_CAIRNS];
  private charm: CharmRecord | null = MOCK_CHARM;
  private history: HistoryRecord[] = [...MOCK_HISTORY];
  private visits: VisitRecord[] = [...MOCK_VISITS];
  private tokens: TokenRecord[] = [...MOCK_TOKENS];
  private communityTokens: TokenRecord[] = [...MOCK_COMMUNITY_TOKENS];
  private tokenDisplays: TokenDisplayRecord[] = [...MOCK_TOKEN_DISPLAYS];

  get did(): string {
    return MOCK_USER.did;
  }

  async getCairn(handleOrDid: string, name: string): Promise<CairnRecord | null> {
    const resolvedDid = resolveMockHandleToDid(handleOrDid);
    if (resolvedDid) {
      const cairn = this.cairns.find(
        (c) =>
          c.uri.startsWith(`at://${resolvedDid}/`) && c.value.name === name
      );
      return cairn ?? null;
    }
    const cairn = this.cairns.find((c) => c.value.name === name);
    return cairn ?? null;
  }

  async getCairnByUri(uri: string): Promise<CairnRecord | null> {
    const cairn = this.cairns.find((c) => c.uri === uri);
    return cairn ?? null;
  }

  async listCairns(
    handleOrDid: string,
    options?: { limit?: number; cursor?: string }
  ): Promise<ListRecordsResponse<CairnRecord>> {
    const limit = options?.limit ?? 50;
    const resolvedDid = resolveMockHandleToDid(handleOrDid) ?? handleOrDid;
    const matching = this.cairns.filter((c) =>
      c.uri.startsWith(`at://${resolvedDid}/`)
    );
    return {
      records: matching.slice(0, limit),
      cursor: undefined,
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

  async uploadImage(data: Uint8Array, mimeType: string): Promise<BlobRef> {
    return {
      $type: "blob",
      ref: { $link: `mock-cid-${Date.now()}` },
      mimeType,
      size: data.length,
    };
  }

  async createCairn(input: CreateCairnInput): Promise<CairnRecord> {
    const existing = this.cairns.find(
      (c) =>
        c.uri.startsWith(`at://${MOCK_USER.did}/`) &&
        c.value.name === input.name
    );
    if (existing) {
      throw new Error(`A cairn with name "${input.name}" already exists`);
    }

    const rkey = `mock-${Date.now()}`;
    const record: CairnRecord = {
      uri: `at://${MOCK_USER.did}/garden.cairn.definition/${rkey}`,
      cid: `mock-cid-${rkey}`,
      value: {
        $type: "garden.cairn.definition",
        name: input.name,
        title: input.title,
        description: input.description,
        imagery: input.imagery,
        imageAlt: input.imageAlt,
        tags: input.tags,
        visibility: input.visibility,
        moderation: input.moderation,
        tokenConfig: input.tokenConfig,
        charmConfig: input.charmConfig,
        theme: input.theme,
        createdAt: new Date().toISOString(),
      },
    };
    this.cairns.unshift(record);
    return record;
  }

  async updateCairn(uri: string, input: UpdateCairnInput): Promise<CairnRecord> {
    const index = this.cairns.findIndex((c) => c.uri === uri);
    if (index === -1) {
      throw new Error("Cairn not found");
    }
    if (!uri.startsWith(`at://${MOCK_USER.did}/`)) {
      throw new Error("Cannot update cairn owned by another user");
    }

    const existing = this.cairns[index];
    const updatedRecord: CairnRecord = {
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
        moderation: input.moderation ?? existing.value.moderation,
        tokenConfig: input.tokenConfig ?? existing.value.tokenConfig,
        charmConfig: input.charmConfig ?? existing.value.charmConfig,
        theme: input.theme ?? existing.value.theme,
      },
    };

    this.cairns[index] = updatedRecord;
    return updatedRecord;
  }

  async deleteCairn(uri: string): Promise<void> {
    if (!uri.startsWith(`at://${MOCK_USER.did}/`)) {
      throw new Error("Cannot delete cairn owned by another user");
    }
    const index = this.cairns.findIndex((c) => c.uri === uri);
    if (index === -1) {
      throw new Error("Cairn not found");
    }
    this.cairns.splice(index, 1);
  }

  async visit(cairnUri: string): Promise<VisitRecord> {
    const rkey = `mock-visit-${Date.now()}`;
    const record: VisitRecord = {
      uri: `at://${MOCK_USER.did}/garden.cairn.visit/${rkey}`,
      cid: `mock-cid-${rkey}`,
      value: {
        $type: "garden.cairn.visit",
        cairn: cairnUri,
        createdAt: new Date().toISOString(),
      },
    };
    this.visits.unshift(record);
    return record;
  }

  async leaveToken(
    cairnUri: string,
    visitUri: string,
    input: LeaveTokenInput = {}
  ): Promise<TokenRecord> {
    const rkey = `mock-token-${Date.now()}`;
    const record: TokenRecord = {
      uri: `at://${MOCK_USER.did}/garden.cairn.token/${rkey}`,
      cid: `mock-cid-${rkey}`,
      value: {
        $type: "garden.cairn.token",
        cairn: cairnUri,
        visit: visitUri,
        content: input.content,
        createdAt: new Date().toISOString(),
      },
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
        uri: `at://${MOCK_USER.did}/garden.cairn.history/${Date.now()}`,
        cid: `mock-history-cid-${Date.now()}`,
        value: {
          $type: "garden.cairn.history",
          cairn: this.charm.value.cairn,
          content: this.charm.value.content,
          receivedAt: this.charm.value.receivedAt,
        },
      });
    }
    this.charm = {
      uri: `at://${MOCK_USER.did}/garden.cairn.charm/self`,
      cid: `mock-charm-cid-${Date.now()}`,
      value: {
        $type: "garden.cairn.charm",
        cairn: cairnUri,
        visit: visitUri,
        token: tokenUri,
        content: {
          text: charmContent.text,
          symbol: charmContent.symbol,
        },
        receivedAt: new Date().toISOString(),
      },
    };
  }

  async setDownCharm(): Promise<void> {
    if (!this.charm) {
      return;
    }
    this.history.unshift({
      uri: `at://${MOCK_USER.did}/garden.cairn.history/${Date.now()}`,
      cid: `mock-history-cid-${Date.now()}`,
      value: {
        $type: "garden.cairn.history",
        cairn: this.charm.value.cairn,
        content: this.charm.value.content,
        receivedAt: this.charm.value.receivedAt,
      },
    });
    this.charm = null;
  }

  async getCharm(): Promise<CharmRecord | null> {
    return this.charm;
  }

  async getCharmHistory(
    options?: { limit?: number; cursor?: string }
  ): Promise<ListRecordsResponse<HistoryRecord>> {
    const limit = options?.limit ?? 50;
    return {
      records: this.history.slice(0, limit),
      cursor: undefined,
    };
  }

  async setTokenDisplay(
    cairnUri: string,
    tokenUri: string,
    status: TokenDisplayStatus
  ): Promise<TokenDisplayRecord> {
    if (!cairnUri.startsWith(`at://${MOCK_USER.did}/`)) {
      throw new Error("Cannot moderate tokens on a cairn owned by another user");
    }
    const rkey = tokenUriToRkey(tokenUri);
    const uri = `at://${MOCK_USER.did}/garden.cairn.tokenDisplay/${rkey}`;
    const record: TokenDisplayRecord = {
      uri,
      cid: `mock-display-cid-${Date.now()}`,
      value: {
        $type: "garden.cairn.tokenDisplay",
        cairn: cairnUri,
        token: tokenUri,
        status,
        updatedAt: new Date().toISOString(),
      },
    };

    const existingIdx = this.tokenDisplays.findIndex(
      (d) => d.value.token === tokenUri
    );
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

  async getVisits(
    options?: { limit?: number; cursor?: string }
  ): Promise<ListRecordsResponse<VisitRecord>> {
    const limit = options?.limit ?? 50;
    return {
      records: this.visits.slice(0, limit),
      cursor: undefined,
    };
  }

  async getTokens(
    options?: { limit?: number; cursor?: string }
  ): Promise<ListRecordsResponse<TokenRecord>> {
    const limit = options?.limit ?? 50;
    return {
      records: this.tokens.slice(0, limit),
      cursor: undefined,
    };
  }
}

// Use globalThis to persist across Next.js hot reloads in dev
const globalForMock = globalThis as unknown as {
  mockCairnAgent?: MockCairnAgent;
};

export function getMockCairnAgent(): MockCairnAgent {
  if (!globalForMock.mockCairnAgent) {
    globalForMock.mockCairnAgent = new MockCairnAgent();
  }
  return globalForMock.mockCairnAgent;
}
