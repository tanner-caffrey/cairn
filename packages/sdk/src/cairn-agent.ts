import type { AtpAgent, Agent } from '@atproto/api'
import { TID } from '@atproto/common-web'
import type { SpaceClient } from '@atproto/lex-space'
import type {
  CairnAgentOptions,
  CreateCairnInput,
  UpdateCairnInput,
  LeaveTokenInput,
  RecordPrivateVisitOptions,
  CircleMember,
  CircleCairnResult,
  CairnRecord,
  VisitRecord,
  TokenRecord,
  PrivateTokenRecord,
  CharmRecord,
  HistoryRecord,
  TokenDisplayRecord,
  TokenDisplayStatus,
  ListRecordsResponse,
  CairnDefinition,
  CairnVisit,
  CairnToken,
  CairnCharm,
  CairnHistory,
  CairnTokenDisplay,
  CairnUserDataExport,
  BlobRef,
  ParsedAtUri,
  SpaceAccountAgent,
} from './types.js'
import { tokenUriToRkey } from './utils.js'
import {
  CairnSpacesClient,
  buildJournalSpaceUri,
  extractSpaceAgent,
} from './spaces.js'

const MAX_IMAGE_SIZE = 2 * 1024 * 1024 // 2MB
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']

export const LEXICONS = {
  definition: 'garden.cairn.definition',
  visit: 'garden.cairn.visit',
  token: 'garden.cairn.token',
  charm: 'garden.cairn.charm',
  history: 'garden.cairn.history',
  tokenDisplay: 'garden.cairn.tokenDisplay',
} as const

/**
 * Parse a standard AT URI (`at://<repo>/<collection>/<rkey>`),
 * an ATProto Space URI (`at:space/<authority>/<type>/<skey>`),
 * or an ATProto Space record URI (`at:space/<authority>/<type>/<skey>/<collection>/<rkey>`).
 */
export function parseAtUri(uri: string): ParsedAtUri {
  const repoMatch = uri.match(/^at:\/\/([^/]+)\/([^/]+)\/([^/]+)$/)
  if (repoMatch) {
    return {
      isSpace: false,
      repo: repoMatch[1],
      authority: repoMatch[1],
      collection: repoMatch[2],
      rkey: repoMatch[3],
    }
  }

  const spaceRecordMatch = uri.match(
    /^at:space\/([^/]+)\/([^/]+)\/([^/]+)\/([^/]+)\/([^/]+)$/
  )
  if (spaceRecordMatch) {
    return {
      isSpace: true,
      authority: spaceRecordMatch[1],
      type: spaceRecordMatch[2],
      skey: spaceRecordMatch[3],
      repo: spaceRecordMatch[1],
      collection: spaceRecordMatch[4],
      rkey: spaceRecordMatch[5],
    }
  }

  const spaceMatch = uri.match(/^at:space\/([^/]+)\/([^/]+)\/([^/]+)$/)
  if (spaceMatch) {
    return {
      isSpace: true,
      authority: spaceMatch[1],
      type: spaceMatch[2],
      skey: spaceMatch[3],
      repo: spaceMatch[1],
      collection: spaceMatch[2],
      rkey: spaceMatch[3],
    }
  }

  throw new Error(`Invalid AT URI: ${uri}`)
}

/**
 * Normalize ATProto SDK record values into plain JSON objects so hydrated
 * `BlobRef` / `CID` class instances become `{ $type: 'blob', ref: { $link } }`
 * POJOs safe for SvelteKit `devalue` and JSON serialization.
 */
function toPlainJson<T>(value: T): T {
  if (value === undefined || value === null) return value
  return JSON.parse(JSON.stringify(value)) as T
}

export class CairnAgent {
  private agent: Agent | AtpAgent
  private explicitDid?: string
  private explicitSpaceAgent?: SpaceAccountAgent
  private spaceOptions?: SpaceClient.Options
  private spacesClient: CairnSpacesClient | null = null

  constructor(options: CairnAgentOptions) {
    this.agent = options.agent
    this.explicitDid = options.did
    this.explicitSpaceAgent = options.spaceAgent
    this.spaceOptions = options.spaceOptions
  }

  get did(): string | undefined {
    return (
      this.explicitDid ??
      this.agent.did ??
      ('session' in this.agent ? this.agent.session?.did : undefined) ??
      this.explicitSpaceAgent?.did
    )
  }

  private assertLoggedIn(): string {
    const did = this.did
    if (!did) {
      throw new Error('Not logged in')
    }
    return did
  }

  private getSpacesClient(): CairnSpacesClient {
    if (!this.spacesClient) {
      const spaceAgent = extractSpaceAgent(this.agent, this.explicitSpaceAgent)
      if (!spaceAgent) {
        throw new Error(
          'ATProto Spaces requires an authenticated OAuthSession or lex-client AccountAgent (pass spaceAgent in CairnAgentOptions)'
        )
      }
      this.spacesClient = new CairnSpacesClient({
        spaceAgent,
        spaceOptions: this.spaceOptions,
      })
    }
    return this.spacesClient
  }

  private parseAtUri(uri: string): ParsedAtUri {
    return parseAtUri(uri)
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
    let cursor: string | undefined
    const seenCursors = new Set<string>()

    do {
      const page = await this.listCairns(did, { limit: 100, cursor })
      const cairn = page.records.find((r) => r.value.name === name)
      if (cairn) {
        return cairn
      }
      if (!page.cursor || seenCursors.has(page.cursor)) {
        break
      }
      seenCursors.add(page.cursor)
      cursor = page.cursor
    } while (cursor)

    return null
  }

  async getCairnByUri(uri: string): Promise<CairnRecord | null> {
    const parsed = this.parseAtUri(uri)
    if (parsed.isSpace) {
      return null
    }
    if (parsed.collection !== LEXICONS.definition) {
      throw new Error(`Invalid cairn URI: expected ${LEXICONS.definition}, got ${parsed.collection}`)
    }
    try {
      const response = await this.agent.com.atproto.repo.getRecord({
        repo: parsed.repo,
        collection: parsed.collection,
        rkey: parsed.rkey,
      })
      return {
        uri,
        cid: response.data.cid ?? '',
        value: toPlainJson(response.data.value as unknown as CairnDefinition),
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
        value: toPlainJson(r.value as unknown as CairnDefinition),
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

    return toPlainJson(response.data.blob as unknown as BlobRef)
  }

  // --- Creating/Managing Cairns ---

  async createCairn(input: CreateCairnInput): Promise<CairnRecord> {
    const did = this.assertLoggedIn()

    const existing = await this.getCairn(did, input.name)
    if (existing) {
      throw new Error(`A cairn with slug "${input.name}" already exists`)
    }

    const rkey = TID.next().toString()

    const record: CairnDefinition = {
      $type: LEXICONS.definition,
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
      value: toPlainJson(record),
    }
  }

  async updateCairn(uri: string, input: UpdateCairnInput): Promise<CairnRecord> {
    const parsed = this.parseAtUri(uri)
    if (parsed.isSpace) {
      throw new Error('Cannot update a cairn stored in an ATProto Space via com.atproto.repo')
    }
    const did = this.assertLoggedIn()
    if (parsed.repo !== did) {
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
      tags: input.tags ?? existing.value.tags,
      visibility: input.visibility ?? existing.value.visibility,
      allowPrivateTokens: input.allowPrivateTokens ?? existing.value.allowPrivateTokens,
      spaceUri: input.spaceUri === null ? undefined : (input.spaceUri ?? existing.value.spaceUri),
      privateTokensSpaceUri:
        input.privateTokensSpaceUri === null
          ? undefined
          : (input.privateTokensSpaceUri ?? existing.value.privateTokensSpaceUri),
      moderation: input.moderation ?? existing.value.moderation,
      tokenConfig: input.tokenConfig ?? existing.value.tokenConfig,
      charmConfig: input.charmConfig ?? existing.value.charmConfig,
      theme: input.theme ?? existing.value.theme,
    }

    const response = await this.agent.com.atproto.repo.putRecord({
      repo: did,
      collection: LEXICONS.definition,
      rkey: parsed.rkey,
      record: record as unknown as Record<string, unknown>,
    })

    return {
      uri: response.data.uri,
      cid: response.data.cid,
      value: toPlainJson(record),
    }
  }

  async deleteCairn(uri: string): Promise<void> {
    const parsed = this.parseAtUri(uri)
    if (parsed.isSpace) {
      throw new Error('Cannot delete a cairn stored in an ATProto Space via com.atproto.repo')
    }
    const did = this.assertLoggedIn()
    if (parsed.repo !== did) {
      throw new Error('Cannot delete cairn owned by another user')
    }

    await this.agent.com.atproto.repo.deleteRecord({
      repo: did,
      collection: LEXICONS.definition,
      rkey: parsed.rkey,
    })
  }

  // --- Visiting Cairns ---

  async visit(cairnUri: string): Promise<VisitRecord> {
    const did = this.assertLoggedIn()
    const rkey = TID.next().toString()

    const record: CairnVisit = {
      $type: LEXICONS.visit,
      cairn: cairnUri,
      createdAt: new Date().toISOString(),
    }

    const response = await this.agent.com.atproto.repo.createRecord({
      repo: did,
      collection: LEXICONS.visit,
      rkey,
      record: record as unknown as Record<string, unknown>,
    })

    return {
      uri: response.data.uri,
      cid: response.data.cid,
      value: record,
    }
  }

  // --- Leaving Tokens ---

  async leaveToken(cairnUri: string, visitUri: string, input: LeaveTokenInput = {}): Promise<TokenRecord> {
    const did = this.assertLoggedIn()
    const rkey = TID.next().toString()

    const record: CairnToken = {
      $type: LEXICONS.token,
      cairn: cairnUri,
      visit: visitUri,
      content: input.content,
      createdAt: new Date().toISOString(),
    }

    const response = await this.agent.com.atproto.repo.createRecord({
      repo: did,
      collection: LEXICONS.token,
      rkey,
      record: record as unknown as Record<string, unknown>,
    })

    return {
      uri: response.data.uri,
      cid: response.data.cid,
      value: record,
    }
  }

  // --- Reading Visitor Data ---

  async getVisits(
    options?: { limit?: number; cursor?: string; did?: string }
  ): Promise<ListRecordsResponse<VisitRecord>> {
    const did = options?.did ?? this.assertLoggedIn()
    const response = await this.agent.com.atproto.repo.listRecords({
      repo: did,
      collection: LEXICONS.visit,
      limit: options?.limit ?? 50,
      cursor: options?.cursor,
    })
    return {
      records: response.data.records.map((r) => ({
        uri: r.uri,
        cid: r.cid,
        value: toPlainJson(r.value as unknown as CairnVisit),
      })),
      cursor: response.data.cursor,
    }
  }

  async getTokens(
    options?: { limit?: number; cursor?: string; did?: string }
  ): Promise<ListRecordsResponse<TokenRecord>> {
    const did = options?.did ?? this.assertLoggedIn()
    const response = await this.agent.com.atproto.repo.listRecords({
      repo: did,
      collection: LEXICONS.token,
      limit: options?.limit ?? 50,
      cursor: options?.cursor,
    })
    return {
      records: response.data.records.map((r) => ({
        uri: r.uri,
        cid: r.cid,
        value: toPlainJson(r.value as unknown as CairnToken),
      })),
      cursor: response.data.cursor,
    }
  }

  // --- Token Moderation (Token Display) ---

  async setTokenDisplay(
    cairnUri: string,
    tokenUri: string,
    status: TokenDisplayStatus
  ): Promise<TokenDisplayRecord> {
    const did = this.assertLoggedIn()
    const parsedCairn = this.parseAtUri(cairnUri)
    if (parsedCairn.repo !== did) {
      throw new Error('Cannot moderate tokens for a cairn owned by another user')
    }
    this.parseAtUri(tokenUri)

    const rkey = tokenUriToRkey(tokenUri)
    const record: CairnTokenDisplay = {
      $type: LEXICONS.tokenDisplay,
      cairn: cairnUri,
      token: tokenUri,
      status,
      updatedAt: new Date().toISOString(),
    }

    const response = await this.agent.com.atproto.repo.putRecord({
      repo: did,
      collection: LEXICONS.tokenDisplay,
      rkey,
      record: record as unknown as Record<string, unknown>,
    })

    return {
      uri: response.data.uri,
      cid: response.data.cid,
      value: record,
    }
  }

  async listTokenDisplays(
    handleOrDid: string,
    cairnUri?: string
  ): Promise<TokenDisplayRecord[]> {
    const did = await this.resolveHandle(handleOrDid)
    const results: TokenDisplayRecord[] = []
    let cursor: string | undefined
    const seenCursors = new Set<string>()

    do {
      const response = await this.agent.com.atproto.repo.listRecords({
        repo: did,
        collection: LEXICONS.tokenDisplay,
        limit: 100,
        cursor,
      })

      for (const r of response.data.records) {
        const value = toPlainJson(r.value as unknown as CairnTokenDisplay)
        if (!cairnUri || value.cairn === cairnUri) {
          results.push({
            uri: r.uri,
            cid: r.cid,
            value,
          })
        }
      }

      if (!response.data.cursor || seenCursors.has(response.data.cursor)) {
        break
      }
      seenCursors.add(response.data.cursor)
      cursor = response.data.cursor
    } while (cursor)

    return results
  }

  // --- Charms ---

  async acceptCharm(
    cairnUri: string,
    visitUri: string,
    charmConfig: { text?: string; symbol?: string },
    tokenUri?: string
  ): Promise<void> {
    const did = this.assertLoggedIn()

    const existingCharm = await this.getCharm()
    if (existingCharm) {
      await this.archiveCharm(existingCharm)
    }

    const record: CairnCharm = {
      $type: LEXICONS.charm,
      cairn: cairnUri,
      visit: visitUri,
      token: tokenUri,
      content: {
        text: charmConfig.text,
        symbol: charmConfig.symbol,
      },
      receivedAt: new Date().toISOString(),
    }

    await this.agent.com.atproto.repo.putRecord({
      repo: did,
      collection: LEXICONS.charm,
      rkey: 'self',
      record: record as unknown as Record<string, unknown>,
    })
  }

  private async archiveCharm(charm: CharmRecord): Promise<void> {
    const did = this.assertLoggedIn()
    const rkey = TID.next().toString()

    const record: CairnHistory = {
      $type: LEXICONS.history,
      cairn: charm.value.cairn,
      content: charm.value.content,
      receivedAt: charm.value.receivedAt,
    }

    await this.agent.com.atproto.repo.createRecord({
      repo: did,
      collection: LEXICONS.history,
      rkey,
      record: record as unknown as Record<string, unknown>,
    })
  }

  async setDownCharm(): Promise<void> {
    const did = this.assertLoggedIn()
    const existingCharm = await this.getCharm()
    if (!existingCharm) {
      return
    }

    await this.archiveCharm(existingCharm)
    await this.agent.com.atproto.repo.deleteRecord({
      repo: did,
      collection: LEXICONS.charm,
      rkey: 'self',
    })
  }

  async getCharm(did?: string): Promise<CharmRecord | null> {
    const targetDid = did ?? this.assertLoggedIn()
    try {
      const response = await this.agent.com.atproto.repo.getRecord({
        repo: targetDid,
        collection: LEXICONS.charm,
        rkey: 'self',
      })
      return {
        uri: `at://${targetDid}/${LEXICONS.charm}/self`,
        cid: response.data.cid ?? '',
        value: toPlainJson(response.data.value as unknown as CairnCharm),
      }
    } catch (error: unknown) {
      const err = error as { error?: string; message?: string }
      if (err.error === 'RecordNotFound' || err.message?.includes('RecordNotFound')) {
        return null
      }
      throw error
    }
  }

  async getCharmHistory(
    options?: { limit?: number; cursor?: string; did?: string }
  ): Promise<ListRecordsResponse<HistoryRecord>> {
    const did = options?.did ?? this.assertLoggedIn()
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
        value: toPlainJson(r.value as unknown as CairnHistory),
      })),
      cursor: response.data.cursor,
    }
  }

  // --- ATProto Spaces: 1. Personal Journal Space ---

  async recordPrivateVisit(
    cairnUri: string,
    options?: RecordPrivateVisitOptions
  ): Promise<VisitRecord> {
    this.assertLoggedIn()
    return this.getSpacesClient().recordPrivateVisit(cairnUri, options)
  }

  async listPrivateVisits(): Promise<VisitRecord[]> {
    this.assertLoggedIn()
    return this.getSpacesClient().listPrivateVisits()
  }

  async acceptPrivateCharm(
    cairnUri: string,
    visitUri: string,
    charmConfig: { text?: string; symbol?: string },
    tokenUri?: string
  ): Promise<void> {
    this.assertLoggedIn()
    return this.getSpacesClient().acceptPrivateCharm(cairnUri, visitUri, charmConfig, tokenUri)
  }

  async getPrivateCharm(): Promise<CharmRecord | null> {
    this.assertLoggedIn()
    return this.getSpacesClient().getPrivateCharm()
  }

  async setDownPrivateCharm(): Promise<void> {
    this.assertLoggedIn()
    return this.getSpacesClient().setDownPrivateCharm()
  }

  async getPrivateCharmHistory(): Promise<HistoryRecord[]> {
    this.assertLoggedIn()
    return this.getSpacesClient().getPrivateCharmHistory()
  }

  // --- ATProto Spaces: 2. Private Creator Moderation Lists ---

  async setPrivateTokenDisplay(
    cairnUri: string,
    tokenUri: string,
    status: TokenDisplayStatus
  ): Promise<TokenDisplayRecord> {
    const did = this.assertLoggedIn()
    const parsedCairn = this.parseAtUri(cairnUri)
    if (parsedCairn.repo !== did) {
      throw new Error('Cannot moderate tokens for a cairn owned by another user')
    }
    this.parseAtUri(tokenUri)
    return this.getSpacesClient().setPrivateTokenDisplay(cairnUri, tokenUri, status)
  }

  async listPrivateTokenDisplays(cairnUri?: string): Promise<TokenDisplayRecord[]> {
    this.assertLoggedIn()
    return this.getSpacesClient().listPrivateTokenDisplays(cairnUri)
  }

  // --- ATProto Spaces: 3. "For the Raiser's Eyes Only" Private Tokens ---

  async createPrivateTokenSpace(cairnUri: string): Promise<string> {
    const did = this.assertLoggedIn()
    const parsedCairn = this.parseAtUri(cairnUri)
    if (parsedCairn.repo !== did) {
      throw new Error('Cannot create private token space for a cairn owned by another user')
    }
    return this.getSpacesClient().createPrivateTokenSpace(cairnUri)
  }

  async leavePrivateToken(
    spaceUri: string,
    cairnUri: string,
    content: Record<string, unknown>,
    visitUri?: string
  ): Promise<PrivateTokenRecord> {
    this.assertLoggedIn()
    return this.getSpacesClient().leavePrivateToken(spaceUri, cairnUri, content, visitUri)
  }

  async listPrivateTokens(spaceUri: string): Promise<PrivateTokenRecord[]> {
    this.assertLoggedIn()
    return this.getSpacesClient().listPrivateTokens(spaceUri)
  }

  // --- ATProto Spaces: 4. Invite-Only / Circle Cairns ---

  async createCircleCairn(
    input: CreateCairnInput,
    memberDids?: string[]
  ): Promise<CircleCairnResult> {
    this.assertLoggedIn()
    return this.getSpacesClient().createCircleCairn(input, memberDids)
  }

  async addCircleMember(
    spaceUri: string,
    did: string,
    permissions?: { read?: boolean; write?: boolean }
  ): Promise<CircleMember> {
    this.assertLoggedIn()
    return this.getSpacesClient().addCircleMember(spaceUri, did, permissions)
  }

  async removeCircleMember(spaceUri: string, did: string): Promise<void> {
    this.assertLoggedIn()
    return this.getSpacesClient().removeCircleMember(spaceUri, did)
  }

  async listCircleMembers(spaceUri: string): Promise<CircleMember[]> {
    this.assertLoggedIn()
    return this.getSpacesClient().listCircleMembers(spaceUri)
  }

  async getCircleCairn(spaceUri: string): Promise<CairnRecord | null> {
    this.assertLoggedIn()
    return this.getSpacesClient().getCircleCairn(spaceUri)
  }

  // --- Full Portable User Data Export ---

  private async paginateAll<T>(
    fetchPage: (cursor?: string) => Promise<ListRecordsResponse<T>>
  ): Promise<T[]> {
    const all: T[] = []
    let cursor: string | undefined
    const seenCursors = new Set<string>()

    do {
      const page = await fetchPage(cursor)
      all.push(...page.records)
      if (!page.cursor || seenCursors.has(page.cursor)) {
        break
      }
      seenCursors.add(page.cursor)
      cursor = page.cursor
    } while (cursor)

    return all
  }

  async exportUserData(): Promise<CairnUserDataExport> {
    const did = this.assertLoggedIn()

    const [cairns, visits, tokens, charm, charmHistory, tokenDisplays] = await Promise.all([
      this.paginateAll((cursor) => this.listCairns(did, { limit: 100, cursor })),
      this.paginateAll((cursor) => this.getVisits({ limit: 100, cursor })),
      this.paginateAll((cursor) => this.getTokens({ limit: 100, cursor })),
      this.getCharm(),
      this.paginateAll((cursor) => this.getCharmHistory({ limit: 100, cursor })),
      this.listTokenDisplays(did),
    ])

    let spacesSupported = false
    let privateData: CairnUserDataExport['privateData']

    const spaceAgent = extractSpaceAgent(this.agent, this.explicitSpaceAgent)
    if (spaceAgent) {
      try {
        const spaces = this.getSpacesClient()
        const [privateVisits, privateCharm, privateCharmHistory, privateTokenDisplays] =
          await Promise.all([
            spaces.listPrivateVisits(),
            spaces.getPrivateCharm(),
            spaces.getPrivateCharmHistory(),
            spaces.listPrivateTokenDisplays(),
          ])

        spacesSupported = true
        privateData = {
          journalSpaceUri: buildJournalSpaceUri(did),
          visits: privateVisits,
          charm: privateCharm,
          charmHistory: privateCharmHistory,
          tokenDisplays: privateTokenDisplays,
        }
      } catch {
        // Gracefully skip private Spaces data if PDS or OAuth session does not support Spaces
        spacesSupported = false
      }
    }

    return {
      exportedAt: new Date().toISOString(),
      did,
      cairns,
      visits,
      tokens,
      charm,
      charmHistory,
      tokenDisplays,
      spacesSupported,
      ...(privateData ? { privateData } : {}),
    }
  }
}
