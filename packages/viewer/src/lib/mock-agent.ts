import type {
  CairnRecord,
  BlessingRecord,
  HistoryRecord,
  InteractionRecord,
  VisitorRecord,
  ListRecordsResponse,
  CreateCairnInput,
  UpdateCairnInput,
  InteractInput,
  BlobRef,
} from "@cairn-garden/sdk";
import {
  MOCK_USER,
  MOCK_CAIRNS,
  MOCK_BLESSING,
  MOCK_HISTORY,
  MOCK_INTERACTIONS,
  MOCK_VISITORS,
} from "./mock-data";

export class MockCairnAgent {
  private cairns: CairnRecord[] = [...MOCK_CAIRNS];
  private blessing: BlessingRecord | null = MOCK_BLESSING;
  private history: HistoryRecord[] = [...MOCK_HISTORY];
  private interactions: InteractionRecord[] = [...MOCK_INTERACTIONS];
  private visitors: VisitorRecord[] = [...MOCK_VISITORS];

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
        type: input.type,
        title: input.title,
        description: input.description,
        shortCode: input.shortCode,
        imagery: input.imagery,
        imageAlt: input.imageAlt,
        blessing: input.blessing,
        visitorTracking: input.visitorTracking,
        showVisitorCount: input.showVisitorCount,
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
        blessing: input.blessing ?? existing.value.blessing,
        visitorTracking: input.visitorTracking ?? existing.value.visitorTracking,
        showVisitorCount: input.showVisitorCount ?? existing.value.showVisitorCount,
        theme: input.theme ?? existing.value.theme,
      },
    };

    this.cairns[index] = updatedRecord;
    return updatedRecord;
  }

  async interact(cairnUri: string, input: InteractInput = {}): Promise<InteractionRecord> {
    const rkey = `mock-interaction-${Date.now()}`;
    const record: InteractionRecord = {
      uri: `at://${MOCK_USER.did}/garden.cairn.interaction/${rkey}`,
      cid: `mock-cid-${rkey}`,
      value: {
        $type: "garden.cairn.interaction",
        cairn: cairnUri,
        content: input.content,
        createdAt: new Date().toISOString(),
      },
    };
    this.interactions.unshift(record);

    if (input.acceptBlessing) {
      const cairn = await this.getCairnByUri(cairnUri);
      if (cairn?.value.blessing?.enabled) {
        if (this.blessing) {
          this.history.unshift({
            uri: `at://${MOCK_USER.did}/garden.cairn.history/${Date.now()}`,
            cid: `mock-history-cid-${Date.now()}`,
            value: {
              $type: "garden.cairn.history",
              cairn: this.blessing.value.cairn,
              interaction: this.blessing.value.interaction,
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
            interaction: record.uri,
            content: {
              text: cairn.value.blessing.text,
              symbol: cairn.value.blessing.symbol,
            },
            receivedAt: new Date().toISOString(),
          },
        };
      }
    }

    return record;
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

  async getInteractions(
    options?: { limit?: number; cursor?: string }
  ): Promise<ListRecordsResponse<InteractionRecord>> {
    const limit = options?.limit ?? 50;
    return {
      records: this.interactions.slice(0, limit),
      cursor: undefined,
    };
  }

  async getVisitors(
    cairnUri: string,
    options?: { limit?: number; cursor?: string }
  ): Promise<ListRecordsResponse<VisitorRecord>> {
    const limit = options?.limit ?? 50;
    const filtered = this.visitors.filter((v) => v.value.cairn === cairnUri);
    return {
      records: filtered.slice(0, limit),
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
