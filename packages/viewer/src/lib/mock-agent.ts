import type {
  CairnRecord,
  BlessingRecord,
  HistoryRecord,
  VisitRecord,
  TokenRecord,
  ListRecordsResponse,
  CreateCairnInput,
  UpdateCairnInput,
  LeaveTokenInput,
  BlobRef,
} from "@cairn-garden/sdk";
import {
  MOCK_USER,
  MOCK_CAIRNS,
  MOCK_BLESSING,
  MOCK_HISTORY,
  MOCK_VISITS,
  MOCK_TOKENS,
} from "./mock-data";

export class MockCairnAgent {
  private cairns: CairnRecord[] = [...MOCK_CAIRNS];
  private blessing: BlessingRecord | null = MOCK_BLESSING;
  private history: HistoryRecord[] = [...MOCK_HISTORY];
  private visits: VisitRecord[] = [...MOCK_VISITS];
  private tokens: TokenRecord[] = [...MOCK_TOKENS];

  get did(): string {
    return MOCK_USER.did;
  }

  async getCairn(handleOrDid: string, name: string): Promise<CairnRecord | null> {
    const cairn = this.cairns.find((c) => c.value.name === name);
    return cairn ?? null;
  }

  async getCairnByUri(uri: string): Promise<CairnRecord | null> {
    const cairn = this.cairns.find((c) => c.uri === uri);
    return cairn ?? null;
  }

  async listCairns(
    _handleOrDid: string,
    options?: { limit?: number; cursor?: string }
  ): Promise<ListRecordsResponse<CairnRecord>> {
    const limit = options?.limit ?? 50;
    return {
      records: this.cairns.slice(0, limit),
      cursor: undefined,
    };
  }

  async uploadImage(_data: Uint8Array, mimeType: string): Promise<BlobRef> {
    return {
      $type: "blob",
      ref: { $link: `mock-cid-${Date.now()}` },
      mimeType,
      size: _data.length,
    };
  }

  async createCairn(input: CreateCairnInput): Promise<CairnRecord> {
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
        location: input.location,
        moderation: input.moderation,
        tokenConfig: input.tokenConfig,
        blessingConfig: input.blessingConfig,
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

    const existing = this.cairns[index];
    const updatedRecord: CairnRecord = {
      uri: existing.uri,
      cid: `mock-cid-updated-${Date.now()}`,
      value: {
        ...existing.value,
        title: input.title ?? existing.value.title,
        description: input.description ?? existing.value.description,
        imagery: input.imagery === null ? undefined : (input.imagery ?? existing.value.imagery),
        imageAlt: input.imageAlt === null ? undefined : (input.imageAlt ?? existing.value.imageAlt),
        tags: input.tags ?? existing.value.tags,
        visibility: input.visibility ?? existing.value.visibility,
        location: input.location === null ? undefined : (input.location ?? existing.value.location),
        moderation: input.moderation ?? existing.value.moderation,
        tokenConfig: input.tokenConfig ?? existing.value.tokenConfig,
        blessingConfig: input.blessingConfig ?? existing.value.blessingConfig,
        theme: input.theme ?? existing.value.theme,
      },
    };

    this.cairns[index] = updatedRecord;
    return updatedRecord;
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

    // Check blessing on visit
    const cairn = await this.getCairnByUri(cairnUri);
    if (
      cairn?.value.blessingConfig?.enabled &&
      (cairn.value.blessingConfig.trigger === "on-visit" ||
        cairn.value.blessingConfig.trigger === "on-either")
    ) {
      await this.acceptBlessing(cairnUri, record.uri, {
        text: cairn.value.blessingConfig.text,
        symbol: cairn.value.blessingConfig.symbol,
      });
    }

    return record;
  }

  async leaveToken(cairnUri: string, visitUri: string, input: LeaveTokenInput = {}): Promise<TokenRecord> {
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

    // Check blessing on token
    const cairn = await this.getCairnByUri(cairnUri);
    if (
      cairn?.value.blessingConfig?.enabled &&
      (cairn.value.blessingConfig.trigger === "on-token" ||
        cairn.value.blessingConfig.trigger === "on-either")
    ) {
      await this.acceptBlessing(cairnUri, visitUri, {
        text: cairn.value.blessingConfig.text,
        symbol: cairn.value.blessingConfig.symbol,
      }, record.uri);
    }

    return record;
  }

  async acceptBlessing(
    cairnUri: string,
    visitUri: string,
    blessingContent: { text?: string; symbol?: string },
    tokenUri?: string
  ): Promise<void> {
    if (this.blessing) {
      this.history.unshift({
        uri: `at://${MOCK_USER.did}/garden.cairn.history/${Date.now()}`,
        cid: `mock-history-cid-${Date.now()}`,
        value: {
          $type: "garden.cairn.history",
          cairn: this.blessing.value.cairn,
          content: this.blessing.value.content,
          receivedAt: this.blessing.value.receivedAt,
        },
      });
    }
    this.blessing = {
      uri: `at://${MOCK_USER.did}/garden.cairn.blessing/self`,
      cid: `mock-blessing-cid-${Date.now()}`,
      value: {
        $type: "garden.cairn.blessing",
        cairn: cairnUri,
        visit: visitUri,
        token: tokenUri,
        content: {
          text: blessingContent.text,
          symbol: blessingContent.symbol,
        },
        receivedAt: new Date().toISOString(),
      },
    };
  }

  async getBlessing(): Promise<BlessingRecord | null> {
    return this.blessing;
  }

  async getBlessingHistory(
    options?: { limit?: number; cursor?: string }
  ): Promise<ListRecordsResponse<HistoryRecord>> {
    const limit = options?.limit ?? 50;
    return {
      records: this.history.slice(0, limit),
      cursor: undefined,
    };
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
const globalForMock = globalThis as unknown as { mockCairnAgent?: MockCairnAgent };

export function getMockCairnAgent(): MockCairnAgent {
  if (!globalForMock.mockCairnAgent) {
    globalForMock.mockCairnAgent = new MockCairnAgent();
  }
  return globalForMock.mockCairnAgent;
}
