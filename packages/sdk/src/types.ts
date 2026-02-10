import type { AtpAgent, Agent } from '@atproto/api'

export interface BlessingConfig {
  enabled?: boolean
  text?: string
  symbol?: string
}

export interface VisitorTrackingConfig {
  enabled?: boolean
  preset?: 'none' | 'anonymous' | 'guestbook' | 'full'
  fields?: ('timestamp' | 'identity' | 'preview' | 'content')[]
  previewLength?: number
  visibility?: 'private' | 'creator-only' | 'public'
}

export interface ThemeConfig {
  preset?: 'default' | 'light' | 'forest' | 'ocean' | 'sunset' | 'midnight'
  backgroundColor?: string
  textColor?: string
  accentColor?: string
  fontFamily?: 'sans' | 'serif' | 'mono'
}

export interface BlessingContent {
  text?: string
  symbol?: string
}

export interface VisitorInfo {
  did?: string
  handle?: string
  displayName?: string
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
  shortCode?: string
  type: string
  title: string
  description?: string
  imagery?: BlobRef
  imageAlt?: string
  blessing?: BlessingConfig
  visitorTracking?: VisitorTrackingConfig
  showVisitorCount?: boolean
  theme?: ThemeConfig
  createdAt: string
}

export interface CairnInteraction {
  $type: 'garden.cairn.interaction'
  cairn: string
  content?: Record<string, unknown>
  createdAt: string
}

export interface CairnBlessing {
  $type: 'garden.cairn.blessing'
  cairn: string
  interaction?: string
  content?: BlessingContent
  visibility?: 'private' | 'public'
  receivedAt: string
}

export interface CairnHistory {
  $type: 'garden.cairn.history'
  cairn: string
  interaction?: string
  content?: BlessingContent
  receivedAt: string
}

export interface CairnVisitor {
  $type: 'garden.cairn.visitor'
  cairn: string
  interaction?: string
  visitor?: VisitorInfo
  contentPreview?: string
  visitedAt: string
}

export interface CairnAgentOptions {
  agent: Agent | AtpAgent
}

export interface CreateCairnInput {
  name: string
  type: string
  title: string
  description?: string
  shortCode?: string
  imagery?: BlobRef
  imageAlt?: string
  blessing?: BlessingConfig
  visitorTracking?: VisitorTrackingConfig
  showVisitorCount?: boolean
  theme?: ThemeConfig
}

export interface UpdateCairnInput {
  title?: string
  description?: string
  imagery?: BlobRef | null
  imageAlt?: string | null
  blessing?: BlessingConfig
  visitorTracking?: VisitorTrackingConfig
  showVisitorCount?: boolean
  theme?: ThemeConfig
}

export interface InteractInput {
  content?: Record<string, unknown>
  acceptBlessing?: boolean
}

export interface CairnRecord {
  uri: string
  cid: string
  value: CairnDefinition
}

export interface InteractionRecord {
  uri: string
  cid: string
  value: CairnInteraction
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

export interface VisitorRecord {
  uri: string
  cid: string
  value: CairnVisitor
}

export interface ListRecordsResponse<T> {
  records: T[]
  cursor?: string
}
