import type { AtpAgent, Agent } from '@atproto/api'

export interface BlessingConfig {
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

export interface LocationConfig {
  label?: string
  coordinates?: {
    lat: string
    lng: string
  }
}

export interface ThemeConfig {
  preset?: 'trail-dark' | 'quiet-light' | 'twilight' | 'forest'
  backgroundColor?: string
  textColor?: string
  accentColor?: string
  fontFamily?: 'sans' | 'serif' | 'mono'
}

export interface BlessingContent {
  text?: string
  symbol?: string
}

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
  visibility?: 'public' | 'unlisted'
  location?: LocationConfig
  moderation?: ModerationConfig
  tokenConfig?: TokenConfig
  blessingConfig?: BlessingConfig
  theme?: ThemeConfig
  createdAt: string
}

export interface CairnVisit {
  $type: 'garden.cairn.visit'
  cairn: string
  createdAt: string
}

export interface CairnToken {
  $type: 'garden.cairn.token'
  cairn: string
  visit: string
  content?: Record<string, unknown>
  createdAt: string
}

export interface CairnBlessing {
  $type: 'garden.cairn.blessing'
  cairn: string
  visit?: string
  token?: string
  content?: BlessingContent
  visibility?: 'private' | 'public'
  receivedAt: string
}

export interface CairnHistory {
  $type: 'garden.cairn.history'
  cairn: string
  content?: BlessingContent
  receivedAt: string
}

export interface CairnAgentOptions {
  agent: Agent | AtpAgent
}

export interface CreateCairnInput {
  name: string
  title: string
  description?: string
  imagery?: BlobRef
  imageAlt?: string
  tags?: string[]
  visibility?: 'public' | 'unlisted'
  location?: LocationConfig
  moderation?: ModerationConfig
  tokenConfig?: TokenConfig
  blessingConfig?: BlessingConfig
  theme?: ThemeConfig
}

export interface UpdateCairnInput {
  title?: string
  description?: string
  imagery?: BlobRef | null
  imageAlt?: string | null
  tags?: string[]
  visibility?: 'public' | 'unlisted'
  location?: LocationConfig | null
  moderation?: ModerationConfig
  tokenConfig?: TokenConfig
  blessingConfig?: BlessingConfig
  theme?: ThemeConfig
}

export interface LeaveTokenInput {
  content?: Record<string, unknown>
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

export interface BlessingRecord {
  uri: string
  cid: string
  value: CairnBlessing
}

export interface HistoryRecord {
  uri: string
  cid: string
  value: CairnHistory
}

export interface ListRecordsResponse<T> {
  records: T[]
  cursor?: string
}
