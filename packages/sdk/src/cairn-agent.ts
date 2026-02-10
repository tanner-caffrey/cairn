import type { AtpAgent, Agent } from '@atproto/api'
import { TID } from '@atproto/common-web'
import type {
  CairnAgentOptions,
  CreateCairnInput,
  UpdateCairnInput,
  InteractInput,
  CairnRecord,
  InteractionRecord,
  BlessingRecord,
  HistoryRecord,
  VisitorRecord,
  ListRecordsResponse,
  CairnDefinition,
  CairnInteraction,
  CairnBlessing,
  CairnHistory,
  CairnVisitor,
  BlobRef,
} from './types.js'

const MAX_IMAGE_SIZE = 2 * 1024 * 1024 // 2MB
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']

const LEXICONS = {
  definition: 'garden.cairn.definition',
  interaction: 'garden.cairn.interaction',
  blessing: 'garden.cairn.blessing',
  history: 'garden.cairn.history',
  visitor: 'garden.cairn.visitor',
} as const

export class CairnAgent {
  private agent: Agent | AtpAgent

  constructor(options: CairnAgentOptions) {
    this.agent = options.agent
  }

  get did(): string | undefined {
    // Support both Agent (has .did getter) and AtpAgent (has .session?.did)
    return this.agent.did ?? ('session' in this.agent ? this.agent.session?.did : undefined)
  }

  private assertLoggedIn(): string {
    const did = this.did
    if (!did) {
      throw new Error('Not logged in')
    }
    return did
  }

  private parseAtUri(uri: string): { repo: string; collection: string; rkey: string } {
    const match = uri.match(/^at:\/\/([^/]+)\/([^/]+)\/([^/]+)$/)
    if (!match) {
      throw new Error(`Invalid AT URI: ${uri}`)
    }
    return { repo: match[1], collection: match[2], rkey: match[3] }
  }

  private async resolveHandle(handleOrDid: string): Promise<string> {
    if (handleOrDid.startsWith('did:')) {
      return handleOrDid
    }
    const handle = handleOrDid.startsWith('@') ? handleOrDid.slice(1) : handleOrDid
    const response = await this.agent.resolveHandle({ handle })
    return response.data.did
  }

  // --- Reading Cairns ---

  async getCairn(handleOrDid: string, name: string): Promise<CairnRecord | null> {
    const did = await this.resolveHandle(handleOrDid)
    const cairns = await this.listCairns(did)
    const cairn = cairns.records.find((r) => r.value.name === name)
    return cairn ?? null
  }

  async getCairnByUri(uri: string): Promise<CairnRecord | null> {
    const { repo, collection, rkey } = this.parseAtUri(uri)
    if (collection !== LEXICONS.definition) {
      throw new Error(`Invalid cairn URI: expected ${LEXICONS.definition}, got ${collection}`)
    }
    try {
      const response = await this.agent.com.atproto.repo.getRecord({
        repo,
        collection,
        rkey,
      })
      return {
        uri,
        cid: response.data.cid ?? '',
        value: response.data.value as unknown as CairnDefinition,
      }
    } catch (error: unknown) {
      const err = error as { error?: string; message?: string }
      if (err.error === 'RecordNotFound' || err.message?.includes('RecordNotFound')) {
        return null
      }
      throw error
    }
  }

  async listCairns(
    handleOrDid: string,
    options?: { limit?: number; cursor?: string }
  ): Promise<ListRecordsResponse<CairnRecord>> {
    const did = await this.resolveHandle(handleOrDid)
    const response = await this.agent.com.atproto.repo.listRecords({
      repo: did,
      collection: LEXICONS.definition,
      limit: options?.limit ?? 50,
      cursor: options?.cursor,
    })
    return {
      records: response.data.records.map((r) => ({
        uri: r.uri,
        cid: r.cid,
        value: r.value as unknown as CairnDefinition,
      })),
      cursor: response.data.cursor,
    }
  }

  // --- Image Upload ---

  async uploadImage(data: Uint8Array, mimeType: string): Promise<BlobRef> {
    if (data.length > MAX_IMAGE_SIZE) {
      throw new Error(`Image exceeds ${MAX_IMAGE_SIZE / 1024 / 1024}MB limit`)
    }
    if (!ALLOWED_IMAGE_TYPES.includes(mimeType)) {
      throw new Error(`Invalid image type: ${mimeType}. Allowed: ${ALLOWED_IMAGE_TYPES.join(', ')}`)
    }

    const response = await this.agent.com.atproto.repo.uploadBlob(data, {
      encoding: mimeType,
    })

    return response.data.blob as unknown as BlobRef
  }

  // --- Creating/Managing Cairns ---

  async createCairn(input: CreateCairnInput): Promise<CairnRecord> {
    const did = this.assertLoggedIn()
    const rkey = TID.next().toString()

    const record: CairnDefinition = {
      $type: LEXICONS.definition,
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
    }

    const response = await this.agent.com.atproto.repo.createRecord({
      repo: did,
      collection: LEXICONS.definition,
      rkey,
      record: record as unknown as Record<string, unknown>,
    })

    return {
      uri: response.data.uri,
      cid: response.data.cid,
      value: record,
    }
  }

  async updateCairn(uri: string, input: UpdateCairnInput): Promise<CairnRecord> {
    const { repo, rkey } = this.parseAtUri(uri)
    const did = this.assertLoggedIn()
    if (repo !== did) {
      throw new Error('Cannot update cairn owned by another user')
    }

    const existing = await this.getCairnByUri(uri)
    if (!existing) {
      throw new Error('Cairn not found')
    }

    const record: CairnDefinition = {
      ...existing.value,
      title: input.title ?? existing.value.title,
      description: input.description ?? existing.value.description,
      imagery: input.imagery === null ? undefined : (input.imagery ?? existing.value.imagery),
      imageAlt: input.imageAlt === null ? undefined : (input.imageAlt ?? existing.value.imageAlt),
      blessing: input.blessing ?? existing.value.blessing,
      visitorTracking: input.visitorTracking ?? existing.value.visitorTracking,
      showVisitorCount: input.showVisitorCount ?? existing.value.showVisitorCount,
      theme: input.theme ?? existing.value.theme,
    }

    const response = await this.agent.com.atproto.repo.putRecord({
      repo: did,
      collection: LEXICONS.definition,
      rkey,
      record: record as unknown as Record<string, unknown>,
    })

    return {
      uri: response.data.uri,
      cid: response.data.cid,
      value: record,
    }
  }

  async deleteCairn(uri: string): Promise<void> {
    const { repo, rkey } = this.parseAtUri(uri)
    const did = this.assertLoggedIn()
    if (repo !== did) {
      throw new Error('Cannot delete cairn owned by another user')
    }

    await this.agent.com.atproto.repo.deleteRecord({
      repo: did,
      collection: LEXICONS.definition,
      rkey,
    })
  }

  // --- Interacting with Cairns (as visitor) ---

  async interact(cairnUri: string, input: InteractInput = {}): Promise<InteractionRecord> {
    const did = this.assertLoggedIn()
    const rkey = TID.next().toString()

    const record: CairnInteraction = {
      $type: LEXICONS.interaction,
      cairn: cairnUri,
      content: input.content,
      createdAt: new Date().toISOString(),
    }

    const response = await this.agent.com.atproto.repo.createRecord({
      repo: did,
      collection: LEXICONS.interaction,
      rkey,
      record: record as unknown as Record<string, unknown>,
    })

    const interactionUri = response.data.uri

    if (input.acceptBlessing) {
      const cairn = await this.getCairnByUri(cairnUri)
      if (cairn?.value.blessing?.enabled) {
        await this.acceptBlessing(cairnUri, interactionUri, cairn.value.blessing)
      }
    }

    return {
      uri: interactionUri,
      cid: response.data.cid,
      value: record,
    }
  }

  private async acceptBlessing(
    cairnUri: string,
    interactionUri: string,
    blessingConfig: { text?: string; symbol?: string }
  ): Promise<void> {
    const did = this.assertLoggedIn()

    const existingBlessing = await this.getBlessing()
    if (existingBlessing) {
      await this.archiveBlessing(existingBlessing)
    }

    const record: CairnBlessing = {
      $type: LEXICONS.blessing,
      cairn: cairnUri,
      interaction: interactionUri,
      content: {
        text: blessingConfig.text,
        symbol: blessingConfig.symbol,
      },
      receivedAt: new Date().toISOString(),
    }

    await this.agent.com.atproto.repo.putRecord({
      repo: did,
      collection: LEXICONS.blessing,
      rkey: 'self',
      record: record as unknown as Record<string, unknown>,
    })
  }

  private async archiveBlessing(blessing: BlessingRecord): Promise<void> {
    const did = this.assertLoggedIn()
    const rkey = TID.next().toString()

    const record: CairnHistory = {
      $type: LEXICONS.history,
      cairn: blessing.value.cairn,
      interaction: blessing.value.interaction,
      content: blessing.value.content,
      receivedAt: blessing.value.receivedAt,
    }

    await this.agent.com.atproto.repo.createRecord({
      repo: did,
      collection: LEXICONS.history,
      rkey,
      record: record as unknown as Record<string, unknown>,
    })
  }

  // --- Reading Visitor Data ---

  async getBlessing(): Promise<BlessingRecord | null> {
    const did = this.assertLoggedIn()
    try {
      const response = await this.agent.com.atproto.repo.getRecord({
        repo: did,
        collection: LEXICONS.blessing,
        rkey: 'self',
      })
      return {
        uri: `at://${did}/${LEXICONS.blessing}/self`,
        cid: response.data.cid ?? '',
        value: response.data.value as unknown as CairnBlessing,
      }
    } catch (error: unknown) {
      // Handle record not found - user has no blessing yet
      const err = error as { error?: string; message?: string }
      if (err.error === 'RecordNotFound' || err.message?.includes('RecordNotFound')) {
        return null
      }
      throw error
    }
  }

  async getBlessingHistory(
    options?: { limit?: number; cursor?: string }
  ): Promise<ListRecordsResponse<HistoryRecord>> {
    const did = this.assertLoggedIn()
    const response = await this.agent.com.atproto.repo.listRecords({
      repo: did,
      collection: LEXICONS.history,
      limit: options?.limit ?? 50,
      cursor: options?.cursor,
    })
    return {
      records: response.data.records.map((r) => ({
        uri: r.uri,
        cid: r.cid,
        value: r.value as unknown as CairnHistory,
      })),
      cursor: response.data.cursor,
    }
  }

  async getInteractions(
    options?: { limit?: number; cursor?: string }
  ): Promise<ListRecordsResponse<InteractionRecord>> {
    const did = this.assertLoggedIn()
    const response = await this.agent.com.atproto.repo.listRecords({
      repo: did,
      collection: LEXICONS.interaction,
      limit: options?.limit ?? 50,
      cursor: options?.cursor,
    })
    return {
      records: response.data.records.map((r) => ({
        uri: r.uri,
        cid: r.cid,
        value: r.value as unknown as CairnInteraction,
      })),
      cursor: response.data.cursor,
    }
  }

  // --- Creator: Reading Visitors ---

  async getVisitors(
    cairnUri: string,
    options?: { limit?: number; cursor?: string }
  ): Promise<ListRecordsResponse<VisitorRecord>> {
    const did = this.assertLoggedIn()
    const response = await this.agent.com.atproto.repo.listRecords({
      repo: did,
      collection: LEXICONS.visitor,
      limit: options?.limit ?? 50,
      cursor: options?.cursor,
    })
    const filtered = response.data.records.filter(
      (r) => (r.value as unknown as CairnVisitor).cairn === cairnUri
    )
    return {
      records: filtered.map((r) => ({
        uri: r.uri,
        cid: r.cid,
        value: r.value as unknown as CairnVisitor,
      })),
      cursor: response.data.cursor,
    }
  }

  async recordVisitor(
    cairnUri: string,
    interactionUri: string,
    visitorInfo?: { did?: string; handle?: string; displayName?: string },
    contentPreview?: string
  ): Promise<VisitorRecord> {
    const did = this.assertLoggedIn()
    const rkey = TID.next().toString()

    const record: CairnVisitor = {
      $type: LEXICONS.visitor,
      cairn: cairnUri,
      interaction: interactionUri,
      visitor: visitorInfo,
      contentPreview,
      visitedAt: new Date().toISOString(),
    }

    const response = await this.agent.com.atproto.repo.createRecord({
      repo: did,
      collection: LEXICONS.visitor,
      rkey,
      record: record as unknown as Record<string, unknown>,
    })

    return {
      uri: response.data.uri,
      cid: response.data.cid,
      value: record,
    }
  }
}
