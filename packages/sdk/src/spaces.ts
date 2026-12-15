import type { AtpAgent, Agent } from '@atproto/api'
import { TID } from '@atproto/common-web'
import { l } from '@atproto/lex-schema'
import {
  MemberspacePolicyManager,
  PersonalspacePolicyManager,
  SpaceClient,
  SpaceManager,
  SpaceReader,
  listSpaces,
  memberspace,
  personalspace,
  type SpaceRefString,
} from '@atproto/lex-space'
import type {
  CairnCharm,
  CairnDefinition,
  CairnHistory,
  CairnRecord,
  CairnToken,
  CairnTokenDisplay,
  CairnVisit,
  CharmRecord,
  CircleCairnResult,
  CircleMember,
  CreateCairnInput,
  HistoryRecord,
  PrivateTokenRecord,
  RecordPrivateVisitOptions,
  SpaceAccountAgent,
  TokenDisplayRecord,
  TokenDisplayStatus,
  VisitRecord,
} from './types.js'
import { tokenUriToRkey } from './utils.js'

export {
  MemberspacePolicyManager,
  PersonalspacePolicyManager,
  SpaceClient,
  SpaceManager,
  SpaceReader,
  listSpaces,
  memberspace,
  personalspace,
}

export const SPACE_TYPES = {
  journal: 'garden.cairn.journal',
  privateTokens: 'garden.cairn.privateTokens',
  circle: 'garden.cairn.space',
} as const

const SPACE_LEXICONS = {
  definition: 'garden.cairn.definition',
  visit: 'garden.cairn.visit',
  token: 'garden.cairn.token',
  charm: 'garden.cairn.charm',
  history: 'garden.cairn.history',
  tokenDisplay: 'garden.cairn.tokenDisplay',
} as const

// Permissive LexMap record schemas registered on Cairn's Space declarations so
// SpaceClient.allRecords() and typed Space reads validate Cairn records cleanly.
const anyLexMap = l.lexMap()

const definitionRecordSchema = l.record('any', SPACE_LEXICONS.definition, anyLexMap)
const visitRecordSchema = l.record('tid', SPACE_LEXICONS.visit, anyLexMap)
const tokenRecordSchema = l.record('tid', SPACE_LEXICONS.token, anyLexMap)
const charmRecordSchema = l.record('literal:self', SPACE_LEXICONS.charm, anyLexMap)
const historyRecordSchema = l.record('tid', SPACE_LEXICONS.history, anyLexMap)
const tokenDisplayRecordSchema = l.record('any', SPACE_LEXICONS.tokenDisplay, anyLexMap)

type SpaceTypedRecord<T extends `${string}.${string}.${string}`> = l.LexMap & { $type: T }

/**
 * Space schema for a user's Personal Journal Space:
 * `at:space/<did>/garden.cairn.journal/self`
 */
export const CAIRN_JOURNAL_SPACE = l.space('literal:self', SPACE_TYPES.journal, [
  visitRecordSchema,
  charmRecordSchema,
  historyRecordSchema,
  tokenDisplayRecordSchema,
])

/**
 * Space schema for "For the Raiser's Eyes Only" private tokens:
 * `at:space/<creator-did>/garden.cairn.privateTokens/<skey>`
 */
export const CAIRN_PRIVATE_TOKENS_SPACE = l.space('tid', SPACE_TYPES.privateTokens, [
  tokenRecordSchema,
])

/**
 * Space schema for Invite-Only / Circle Cairns:
 * `at:space/<creator-did>/garden.cairn.space/<skey>`
 */
export const CAIRN_CIRCLE_SPACE = l.space('tid', SPACE_TYPES.circle, [
  definitionRecordSchema,
  visitRecordSchema,
  tokenRecordSchema,
])

export function buildJournalSpaceUri(did: string): SpaceRefString {
  return `at:space/${did}/${SPACE_TYPES.journal}/self` as SpaceRefString
}

// --- PDS Spaces Capability Detection (`supportsSpaces`) ---

const SPACES_CACHE_MAX_ENTRIES = 256
const SPACES_POSITIVE_TTL_MS = 10 * 60 * 1000 // 10 minutes
const SPACES_NEGATIVE_TTL_MS = 2 * 60 * 1000 // 2 minutes
const SPACES_DEFAULT_TIMEOUT_MS = 3000

interface SpacesSupportCacheEntry {
  supported: boolean
  expiresAt: number
}

const spacesSupportCache = new Map<string, SpacesSupportCacheEntry>()

function setSpacesSupportCache(pdsUrl: string, supported: boolean): void {
  if (spacesSupportCache.size >= SPACES_CACHE_MAX_ENTRIES && !spacesSupportCache.has(pdsUrl)) {
    const oldestKey = spacesSupportCache.keys().next().value
    if (oldestKey !== undefined) {
      spacesSupportCache.delete(oldestKey)
    }
  }
  const ttl = supported ? SPACES_POSITIVE_TTL_MS : SPACES_NEGATIVE_TTL_MS
  spacesSupportCache.set(pdsUrl, {
    supported,
    expiresAt: Date.now() + ttl,
  })
}

export function clearSpacesSupportCache(): void {
  spacesSupportCache.clear()
}

export interface SupportsSpacesOptions {
  fetch?: typeof globalThis.fetch
  timeoutMs?: number
  skipCache?: boolean
}

/**
 * Detect whether a PDS implements ATProto Spaces (`com.atproto.space.*`).
 *
 * Sends an unauthenticated `POST /xrpc/com.atproto.space.authorizeSpaceSync`
 * probe with `{}`:
 * - Spaces-enabled PDSes validate the procedure's input schema and return HTTP 400
 *   with `error: "InvalidRequest"` (missing required `"space"`).
 * - Older PDSes or non-Spaces entryways return 401/404/405/501 or fail to connect.
 *
 * Results are cached in a bounded TTL map (10m positive / 2m negative) with a 3s timeout.
 */
export async function supportsSpaces(
  pdsUrl: string,
  options: SupportsSpacesOptions = {}
): Promise<boolean> {
  if (!pdsUrl || typeof pdsUrl !== 'string') {
    return false
  }

  let normalizedUrl: string
  try {
    const parsed = new URL(pdsUrl)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false
    }
    normalizedUrl = parsed.origin + parsed.pathname.replace(/\/+$/, '')
  } catch {
    return false
  }

  if (!options.skipCache) {
    const cached = spacesSupportCache.get(normalizedUrl)
    if (cached && cached.expiresAt > Date.now()) {
      return cached.supported
    }
  }

  const fetchImpl = options.fetch ?? globalThis.fetch
  const timeoutMs = options.timeoutMs ?? SPACES_DEFAULT_TIMEOUT_MS

  try {
    const response = await fetchImpl(
      `${normalizedUrl}/xrpc/com.atproto.space.authorizeSpaceSync`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: '{}',
        signal: AbortSignal.timeout(timeoutMs),
      }
    )

    let supported = false
    if (response.status === 400) {
      try {
        const body = (await response.json()) as { error?: unknown }
        supported = body?.error === 'InvalidRequest'
      } catch {
        supported = false
      }
    }

    setSpacesSupportCache(normalizedUrl, supported)
    return supported
  } catch {
    setSpacesSupportCache(normalizedUrl, false)
    return false
  }
}

// --- Space Agent Extraction & Error Helpers ---

function isDidString(value: unknown): value is `did:${string}:${string}` {
  return typeof value === 'string' && value.startsWith('did:') && value.split(':').length >= 3
}

/**
 * Extract a `@atproto/lex-space` compatible `AccountAgent` from either an explicit
 * `spaceAgent` option or an `@atproto/api` `Agent` backed by an `OAuthSession`.
 */
export function extractSpaceAgent(
  agent: Agent | AtpAgent,
  explicit?: SpaceAccountAgent
): SpaceAccountAgent | null {
  if (explicit && isDidString(explicit.did) && typeof explicit.fetchHandler === 'function') {
    return explicit
  }

  const candidate = agent as unknown as {
    did?: unknown
    fetchHandler?: (path: `/${string}`, init: RequestInit) => Promise<Response>
    sessionManager?: {
      did?: unknown
      fetchHandler?: (path: `/${string}`, init: RequestInit) => Promise<Response>
    }
  }

  const sm = candidate.sessionManager
  if (sm && isDidString(sm.did) && typeof sm.fetchHandler === 'function') {
    const did = sm.did
    const fetchHandler = sm.fetchHandler.bind(sm)
    return {
      did,
      fetchHandler: (path, init) => fetchHandler(path, init),
    }
  }

  if (isDidString(candidate.did) && typeof candidate.fetchHandler === 'function') {
    const did = candidate.did
    const fetchHandler = candidate.fetchHandler.bind(candidate)
    return {
      did,
      fetchHandler: (path, init) => fetchHandler(path, init),
    }
  }

  return null
}

function getSpaceErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined
  const err = error as {
    error?: unknown
    body?: { error?: unknown }
    payload?: { body?: { error?: unknown } }
  }
  if (typeof err.error === 'string') return err.error
  if (typeof err.body?.error === 'string') return err.body.error
  if (typeof err.payload?.body?.error === 'string') return err.payload.body.error
  return undefined
}

export function isSpaceError(error: unknown, code: string): boolean {
  if (getSpaceErrorCode(error) === code) return true
  if (error instanceof Error && error.message.includes(code)) return true
  return false
}

function isNotFoundSpaceError(error: unknown): boolean {
  return (
    isSpaceError(error, 'SpaceNotFound') ||
    isSpaceError(error, 'RepoNotFound') ||
    isSpaceError(error, 'RecordNotFound')
  )
}

function assertDidString(did: string, label = 'DID'): `did:${string}:${string}` {
  if (!isDidString(did)) {
    throw new Error(`Invalid ${label}: ${did}`)
  }
  return did
}

function parseSpaceAuthority(spaceUri: string): `did:${string}:${string}` {
  const match = spaceUri.match(/^at:space\/([^/]+)\/([^/]+)\/([^/]+)$/)
  if (!match) {
    throw new Error(`Invalid Space URI: ${spaceUri}`)
  }
  return assertDidString(match[1], 'space authority DID')
}

export interface CairnSpacesClientOptions {
  spaceAgent: SpaceAccountAgent
  spaceOptions?: SpaceClient.Options
}

/**
 * High-level Cairn Spaces client built directly on `@atproto/lex-space`
 * (`SpaceClient`, `SpaceManager`, `MemberspacePolicyManager`, `personalspace`, `memberspace`).
 */
export class CairnSpacesClient {
  readonly agent: SpaceAccountAgent
  private readonly spaceOptions?: SpaceClient.Options
  private journalSpaceClient: SpaceClient<typeof CAIRN_JOURNAL_SPACE> | null = null

  constructor(options: CairnSpacesClientOptions) {
    this.agent = options.spaceAgent
    this.spaceOptions = options.spaceOptions
  }

  get did(): `did:${string}:${string}` {
    return this.agent.did
  }

  private getJournalSpace(): SpaceClient<typeof CAIRN_JOURNAL_SPACE> {
    if (!this.journalSpaceClient) {
      this.journalSpaceClient = SpaceClient.openSpace(
        CAIRN_JOURNAL_SPACE,
        { authority: this.did },
        { agent: this.agent, ...this.spaceOptions }
      )
    }
    return this.journalSpaceClient
  }

  private async createJournalSpaceIfMissing(): Promise<SpaceClient<typeof CAIRN_JOURNAL_SPACE>> {
    try {
      const created = await SpaceClient.createSpace(
        this.agent,
        CAIRN_JOURNAL_SPACE,
        { policy: personalspace.policy.$build({}) },
        this.spaceOptions
      )
      this.journalSpaceClient = created
      return created
    } catch (error) {
      if (isSpaceError(error, 'SpaceAlreadyExists')) {
        return this.getJournalSpace()
      }
      throw error
    }
  }

  private async withJournalWrite<T>(
    fn: (space: SpaceClient<typeof CAIRN_JOURNAL_SPACE>) => Promise<T>
  ): Promise<T> {
    const space = this.getJournalSpace()
    try {
      return await fn(space)
    } catch (error) {
      if (isSpaceError(error, 'SpaceNotFound')) {
        const created = await this.createJournalSpaceIfMissing()
        return await fn(created)
      }
      throw error
    }
  }

  // --- 1. Personal Journal Space (`at:space/<did>/garden.cairn.journal/self`) ---

  async recordPrivateVisit(
    cairnUri: string,
    options?: RecordPrivateVisitOptions
  ): Promise<VisitRecord> {
    const rkey = TID.next().toString()
    const record: CairnVisit = {
      $type: SPACE_LEXICONS.visit,
      cairn: cairnUri,
      ...(options?.reflection ? { reflection: options.reflection } : {}),
      createdAt: new Date().toISOString(),
    }

    const res = await this.withJournalWrite((space) =>
      space.createRecord(
        record as unknown as SpaceTypedRecord<typeof SPACE_LEXICONS.visit>,
        rkey
      )
    )

    return {
      uri: res.body.uri,
      cid: res.body.cid,
      value: record,
    }
  }

  async listPrivateVisits(): Promise<VisitRecord[]> {
    const space = this.getJournalSpace()
    const results: VisitRecord[] = []
    let cursor: string | undefined
    const seenCursors = new Set<string>()

    try {
      do {
        const res = await space.listRecords({
          collection: SPACE_LEXICONS.visit,
          limit: 100,
          cursor,
        })
        for (const item of res.body.records) {
          if (!item.value) continue
          results.push({
            uri: `at://${this.did}/${item.collection}/${item.rkey}`,
            cid: item.cid,
            value: item.value as unknown as CairnVisit,
          })
        }
        if (!res.body.cursor || seenCursors.has(res.body.cursor)) break
        seenCursors.add(res.body.cursor)
        cursor = res.body.cursor
      } while (cursor)
    } catch (error) {
      if (isNotFoundSpaceError(error)) {
        return []
      }
      throw error
    }

    return results
  }

  async acceptPrivateCharm(
    cairnUri: string,
    visitUri: string,
    charmConfig: { text?: string; symbol?: string },
    tokenUri?: string
  ): Promise<void> {
    const existing = await this.getPrivateCharm()
    if (existing) {
      await this.archivePrivateCharm(existing)
    }

    const record: CairnCharm = {
      $type: SPACE_LEXICONS.charm,
      cairn: cairnUri,
      visit: visitUri,
      ...(tokenUri ? { token: tokenUri } : {}),
      content: {
        ...(charmConfig.text !== undefined ? { text: charmConfig.text } : {}),
        ...(charmConfig.symbol !== undefined ? { symbol: charmConfig.symbol } : {}),
      },
      receivedAt: new Date().toISOString(),
    }

    await this.withJournalWrite((space) =>
      space.putRecord(
        record as unknown as SpaceTypedRecord<typeof SPACE_LEXICONS.charm>,
        'self'
      )
    )
  }

  private async archivePrivateCharm(charm: CharmRecord): Promise<void> {
    const rkey = TID.next().toString()
    const record: CairnHistory = {
      $type: SPACE_LEXICONS.history,
      cairn: charm.value.cairn,
      ...(charm.value.content ? { content: charm.value.content } : {}),
      receivedAt: charm.value.receivedAt,
    }

    await this.withJournalWrite((space) =>
      space.createRecord(
        record as unknown as SpaceTypedRecord<typeof SPACE_LEXICONS.history>,
        rkey
      )
    )
  }

  async getPrivateCharm(): Promise<CharmRecord | null> {
    const space = this.getJournalSpace()
    try {
      const res = await space.getRecord(SPACE_LEXICONS.charm, 'self')
      return {
        uri: res.body.uri,
        cid: res.body.cid,
        value: res.body.value as unknown as CairnCharm,
      }
    } catch (error) {
      if (isNotFoundSpaceError(error)) {
        return null
      }
      throw error
    }
  }

  async setDownPrivateCharm(): Promise<void> {
    const existing = await this.getPrivateCharm()
    if (!existing) {
      return
    }
    await this.archivePrivateCharm(existing)
    const space = this.getJournalSpace()
    await space.deleteRecord(SPACE_LEXICONS.charm, 'self')
  }

  async getPrivateCharmHistory(): Promise<HistoryRecord[]> {
    const space = this.getJournalSpace()
    const results: HistoryRecord[] = []
    let cursor: string | undefined
    const seenCursors = new Set<string>()

    try {
      do {
        const res = await space.listRecords({
          collection: SPACE_LEXICONS.history,
          limit: 100,
          cursor,
        })
        for (const item of res.body.records) {
          if (!item.value) continue
          results.push({
            uri: `at://${this.did}/${item.collection}/${item.rkey}`,
            cid: item.cid,
            value: item.value as unknown as CairnHistory,
          })
        }
        if (!res.body.cursor || seenCursors.has(res.body.cursor)) break
        seenCursors.add(res.body.cursor)
        cursor = res.body.cursor
      } while (cursor)
    } catch (error) {
      if (isNotFoundSpaceError(error)) {
        return []
      }
      throw error
    }

    return results
  }

  // --- 2. Private Creator Moderation Lists ---

  async setPrivateTokenDisplay(
    cairnUri: string,
    tokenUri: string,
    status: TokenDisplayStatus
  ): Promise<TokenDisplayRecord> {
    const rkey = tokenUriToRkey(tokenUri)
    const record: CairnTokenDisplay = {
      $type: SPACE_LEXICONS.tokenDisplay,
      cairn: cairnUri,
      token: tokenUri,
      status,
      updatedAt: new Date().toISOString(),
    }

    const res = await this.withJournalWrite((space) =>
      space.putRecord(
        record as unknown as SpaceTypedRecord<typeof SPACE_LEXICONS.tokenDisplay>,
        rkey
      )
    )

    return {
      uri: res.body.uri,
      cid: res.body.cid,
      value: record,
    }
  }

  async listPrivateTokenDisplays(cairnUri?: string): Promise<TokenDisplayRecord[]> {
    const space = this.getJournalSpace()
    const results: TokenDisplayRecord[] = []
    let cursor: string | undefined
    const seenCursors = new Set<string>()

    try {
      do {
        const res = await space.listRecords({
          collection: SPACE_LEXICONS.tokenDisplay,
          limit: 100,
          cursor,
        })
        for (const item of res.body.records) {
          if (!item.value) continue
          const value = item.value as unknown as CairnTokenDisplay
          if (!cairnUri || value.cairn === cairnUri) {
            results.push({
              uri: `at://${this.did}/${item.collection}/${item.rkey}`,
              cid: item.cid,
              value,
            })
          }
        }
        if (!res.body.cursor || seenCursors.has(res.body.cursor)) break
        seenCursors.add(res.body.cursor)
        cursor = res.body.cursor
      } while (cursor)
    } catch (error) {
      if (isNotFoundSpaceError(error)) {
        return []
      }
      throw error
    }

    return results
  }

  // --- 3. "For the Raiser's Eyes Only" Private Tokens ---

  async createPrivateTokenSpace(_cairnUri: string): Promise<string> {
    const space = await SpaceClient.createSpace(
      this.agent,
      CAIRN_PRIVATE_TOKENS_SPACE,
      {
        policy: memberspace.policy.$build({
          publicRead: false,
          publicWrite: true,
        }),
      },
      this.spaceOptions
    )
    return space.uri
  }

  async leavePrivateToken(
    spaceUri: string,
    cairnUri: string,
    content: Record<string, unknown>,
    visitUri?: string
  ): Promise<PrivateTokenRecord> {
    parseSpaceAuthority(spaceUri)
    const space = SpaceClient.openSpace(
      CAIRN_PRIVATE_TOKENS_SPACE,
      spaceUri as SpaceRefString,
      { agent: this.agent, ...this.spaceOptions }
    )

    const rkey = TID.next().toString()
    const record: CairnToken = {
      $type: SPACE_LEXICONS.token,
      cairn: cairnUri,
      visit: visitUri ?? spaceUri,
      content,
      createdAt: new Date().toISOString(),
    }

    const res = await space.createRecord(
      record as unknown as SpaceTypedRecord<typeof SPACE_LEXICONS.token>,
      rkey
    )

    return {
      uri: res.body.uri,
      rkey,
      cid: res.body.cid,
      authorDid: this.did,
      spaceUri,
      value: record,
    }
  }

  async listPrivateTokens(spaceUri: string): Promise<PrivateTokenRecord[]> {
    const authority = parseSpaceAuthority(spaceUri)
    const space = SpaceClient.openSpace(
      CAIRN_PRIVATE_TOKENS_SPACE,
      spaceUri as SpaceRefString,
      { agent: this.agent, ...this.spaceOptions }
    )

    const results: PrivateTokenRecord[] = []

    try {
      if (authority === this.did) {
        // Raiser is the Space authority: read every writer's verified repo
        for await (const item of space.allRecords()) {
          if (item.collection !== SPACE_LEXICONS.token) continue
          const value = item.record as unknown as CairnToken
          results.push({
            uri: `at://${item.repo}/${item.collection}/${item.rkey}`,
            rkey: item.rkey,
            cid: item.cid.toString(),
            authorDid: item.repo,
            spaceUri,
            value,
          })
        }
      } else {
        // Non-authority visitor: read only their own repo in this Space
        let cursor: string | undefined
        const seenCursors = new Set<string>()
        do {
          const res = await space.listRecords({
            collection: SPACE_LEXICONS.token,
            limit: 100,
            cursor,
          })
          for (const item of res.body.records) {
            if (!item.value) continue
            results.push({
              uri: `at://${this.did}/${item.collection}/${item.rkey}`,
              rkey: item.rkey,
              cid: item.cid,
              authorDid: this.did,
              spaceUri,
              value: item.value as unknown as CairnToken,
            })
          }
          if (!res.body.cursor || seenCursors.has(res.body.cursor)) break
          seenCursors.add(res.body.cursor)
          cursor = res.body.cursor
        } while (cursor)
      }
    } catch (error) {
      if (isNotFoundSpaceError(error)) {
        return []
      }
      throw error
    }

    results.sort(
      (a, b) =>
        new Date(b.value.createdAt).getTime() - new Date(a.value.createdAt).getTime()
    )
    return results
  }

  // --- 4. Invite-Only / Circle Cairns (`at:space/<creator-did>/garden.cairn.space/<skey>`) ---

  async createCircleCairn(
    input: CreateCairnInput,
    memberDids: string[] = []
  ): Promise<CircleCairnResult> {
    const space = await SpaceClient.createSpace(
      this.agent,
      CAIRN_CIRCLE_SPACE,
      {
        policy: memberspace.policy.$build({
          publicRead: false,
          publicWrite: false,
        }),
      },
      this.spaceOptions
    )

    const record: CairnDefinition = {
      $type: SPACE_LEXICONS.definition,
      name: input.name,
      title: input.title,
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.imagery !== undefined ? { imagery: input.imagery } : {}),
      ...(input.imageAlt !== undefined ? { imageAlt: input.imageAlt } : {}),
      ...(input.tags !== undefined ? { tags: input.tags } : {}),
      visibility: 'private',
      ...(input.allowPrivateTokens !== undefined
        ? { allowPrivateTokens: input.allowPrivateTokens }
        : {}),
      spaceUri: space.uri,
      ...(input.privateTokensSpaceUri !== undefined
        ? { privateTokensSpaceUri: input.privateTokensSpaceUri }
        : {}),
      ...(input.moderation !== undefined ? { moderation: input.moderation } : {}),
      ...(input.tokenConfig !== undefined ? { tokenConfig: input.tokenConfig } : {}),
      ...(input.charmConfig !== undefined ? { charmConfig: input.charmConfig } : {}),
      ...(input.theme !== undefined ? { theme: input.theme } : {}),
      createdAt: new Date().toISOString(),
    }

    const res = await space.putRecord(
      record as unknown as SpaceTypedRecord<typeof SPACE_LEXICONS.definition>,
      'self'
    )

    const uniqueMembers = Array.from(
      new Set(memberDids.filter((d) => isDidString(d) && d !== this.did))
    )
    const members: CircleMember[] = uniqueMembers.map((did) => ({
      did,
      read: true,
      write: true,
    }))

    if (members.length > 0) {
      const manager = await SpaceManager.open(this.agent, space.uri, {
        policies: [MemberspacePolicyManager],
      })
      await manager.putMembers(
        members.map((m) => ({
          did: assertDidString(m.did, 'member DID'),
          read: m.read,
          write: m.write,
        }))
      )
    }

    return {
      spaceUri: space.uri,
      cairn: {
        uri: res.body.uri,
        cid: res.body.cid,
        value: record,
      },
      members,
    }
  }

  async addCircleMember(
    spaceUri: string,
    did: string,
    permissions: { read?: boolean; write?: boolean } = {}
  ): Promise<CircleMember> {
    parseSpaceAuthority(spaceUri)
    const memberDid = assertDidString(did, 'member DID')
    const member: CircleMember = {
      did: memberDid,
      read: permissions.read ?? true,
      write: permissions.write ?? true,
    }

    const manager = await SpaceManager.open(this.agent, spaceUri as SpaceRefString, {
      policies: [MemberspacePolicyManager],
    })
    await manager.putMembers([
      {
        did: memberDid,
        read: member.read,
        write: member.write,
      },
    ])

    return member
  }

  async removeCircleMember(spaceUri: string, did: string): Promise<void> {
    parseSpaceAuthority(spaceUri)
    const memberDid = assertDidString(did, 'member DID')

    const manager = await SpaceManager.open(this.agent, spaceUri as SpaceRefString, {
      policies: [MemberspacePolicyManager],
    })
    await manager.removeMembers([memberDid])
  }

  async listCircleMembers(spaceUri: string): Promise<CircleMember[]> {
    parseSpaceAuthority(spaceUri)
    const manager = await SpaceManager.open(this.agent, spaceUri as SpaceRefString, {
      policies: [MemberspacePolicyManager],
    })

    const members: CircleMember[] = []
    for await (const member of manager.members()) {
      members.push({
        did: member.did,
        read: member.read,
        write: member.write,
      })
    }
    return members
  }

  async getCircleCairn(spaceUri: string): Promise<CairnRecord | null> {
    const authority = parseSpaceAuthority(spaceUri)
    const space = SpaceClient.openSpace(
      CAIRN_CIRCLE_SPACE,
      spaceUri as SpaceRefString,
      { agent: this.agent, ...this.spaceOptions }
    )

    try {
      const res = await space.getRecord(
        SPACE_LEXICONS.definition,
        'self',
        authority === this.did ? undefined : { repo: authority }
      )
      return {
        uri: res.body.uri,
        cid: res.body.cid,
        value: res.body.value as unknown as CairnDefinition,
      }
    } catch (error) {
      if (isNotFoundSpaceError(error)) {
        return null
      }
      throw error
    }
  }
}
