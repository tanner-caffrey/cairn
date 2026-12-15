import type { AtpAgent, Agent } from '@atproto/api'
import type { SpaceClient } from '@atproto/lex-space'

export type CairnVisibility = 'public' | 'unlisted' | 'private'

export interface CharmConfig {
  enabled?: boolean
  trigger?: 'on-visit' | 'on-token' | 'on-either'
  text?: string
  symbol?: string
}

export interface TokenConfig {
  defaultSymbol?: 'stone' | 'flower' | 'candle' | 'leaf' | string
  allowText?: boolean
  allowImage?: boolean
  allowLink?: boolean
  visitorChoosesSymbol?: boolean
  prompt?: string
}

export interface ModerationConfig {
  mode?: 'review' | 'open'
}

export interface ThemeConfig {
  preset?: 'trail-dark' | 'hearth' | 'quiet-light' | 'twilight' | 'forest'
  backgroundColor?: string
  textColor?: string
  accentColor?: string
  fontFamily?: 'sans' | 'serif' | 'mono'
}

export interface CharmContent {
  text?: string
  symbol?: string
}

export type TokenDisplayStatus = 'shown' | 'hidden'

export interface BlobRef {
  $type: 'blob'
  ref: { $link: string }
  mimeType: string
  size: number
}

export interface CairnDefinition {
  $type: 'garden.cairn.definition'
  name: string
  title: string
  description?: string
  imagery?: BlobRef
  imageAlt?: string
  tags?: string[]
  visibility?: CairnVisibility
  allowPrivateTokens?: boolean
  spaceUri?: string
  privateTokensSpaceUri?: string
  moderation?: ModerationConfig
  tokenConfig?: TokenConfig
  charmConfig?: CharmConfig
  theme?: ThemeConfig
  createdAt: string
}

export interface CairnVisit {
  $type: 'garden.cairn.visit'
  cairn: string
  reflection?: string
  createdAt: string
}

export interface CairnToken {
  $type: 'garden.cairn.token'
  cairn: string
  visit: string
  content?: Record<string, unknown>
  createdAt: string
}

export interface CairnCharm {
  $type: 'garden.cairn.charm'
  cairn: string
  visit?: string
  token?: string
  content?: CharmContent
  receivedAt: string
}

export interface CairnHistory {
  $type: 'garden.cairn.history'
  cairn: string
  content?: CharmContent
  receivedAt: string
}

export interface CairnTokenDisplay {
  $type: 'garden.cairn.tokenDisplay'
  cairn: string
  token: string
  status: TokenDisplayStatus
  updatedAt: string
}

export type ParsedAtUri =
  | {
      isSpace: false
      repo: string
      authority: string
      collection: string
      rkey: string
    }
  | {
      isSpace: true
      authority: string
      type: string
      skey: string
      repo: string
      collection: string
      rkey: string
    }

/**
 * Authenticated lex-client compatible agent (such as an ATProto OAuthSession)
 * used by `@atproto/lex-space` `SpaceClient` and `SpaceManager`.
 */
export interface SpaceAccountAgent {
  readonly did: `did:${string}:${string}`
  fetchHandler: (path: `/${string}`, init: RequestInit) => Promise<Response>
}

export interface CairnAgentOptions {
  agent: Agent | AtpAgent
  /**
   * Optional explicit DID for read-only public PDS agents (avoids OAuth/DPoP
   * overhead when reading public `com.atproto.repo.*` records).
   */
  did?: string
  /**
   * Optional authenticated lex-client AccountAgent (e.g. OAuthSession) for ATProto Spaces.
   * When omitted, CairnAgent attempts to extract it from `agent.sessionManager` automatically.
   */
  spaceAgent?: SpaceAccountAgent
  /** Optional `@atproto/lex-space` options (custom fetch, didResolver, attestation provider, etc.). */
  spaceOptions?: SpaceClient.Options
}

export interface CreateCairnInput {
  name: string
  title: string
  description?: string
  imagery?: BlobRef
  imageAlt?: string
  tags?: string[]
  visibility?: CairnVisibility
  allowPrivateTokens?: boolean
  spaceUri?: string
  privateTokensSpaceUri?: string
  moderation?: ModerationConfig
  tokenConfig?: TokenConfig
  charmConfig?: CharmConfig
  theme?: ThemeConfig
}

export interface UpdateCairnInput {
  title?: string
  description?: string
  imagery?: BlobRef | null
  imageAlt?: string | null
  tags?: string[]
  visibility?: CairnVisibility
  allowPrivateTokens?: boolean
  spaceUri?: string | null
  privateTokensSpaceUri?: string | null
  moderation?: ModerationConfig
  tokenConfig?: TokenConfig
  charmConfig?: CharmConfig
  theme?: ThemeConfig
}

export interface LeaveTokenInput {
  content?: Record<string, unknown>
}

export interface RecordPrivateVisitOptions {
  reflection?: string
}

export interface CircleMember {
  did: string
  read: boolean
  write: boolean
}

export interface CairnRecord {
  uri: string
  cid: string
  value: CairnDefinition
}

export interface VisitRecord {
  uri: string
  cid: string
  value: CairnVisit
}

export interface TokenRecord {
  uri: string
  cid: string
  value: CairnToken
}

export interface PrivateTokenRecord {
  uri: string
  rkey: string
  cid: string
  authorDid: string
  spaceUri: string
  value: CairnToken
}

export interface CircleCairnResult {
  spaceUri: string
  cairn: CairnRecord
  members: CircleMember[]
}

export interface CharmRecord {
  uri: string
  cid: string
  value: CairnCharm
}

export interface HistoryRecord {
  uri: string
  cid: string
  value: CairnHistory
}

export interface TokenDisplayRecord {
  uri: string
  cid: string
  value: CairnTokenDisplay
}

export interface ListRecordsResponse<T> {
  records: T[]
  cursor?: string
}

export interface CairnUserDataExport {
  exportedAt: string
  did: string
  cairns: CairnRecord[]
  visits: VisitRecord[]
  tokens: TokenRecord[]
  charm: CharmRecord | null
  charmHistory: HistoryRecord[]
  tokenDisplays: TokenDisplayRecord[]
  spacesSupported: boolean
  privateData?: {
    journalSpaceUri: string
    visits: VisitRecord[]
    charm: CharmRecord | null
    charmHistory: HistoryRecord[]
    tokenDisplays: TokenDisplayRecord[]
  }
}
