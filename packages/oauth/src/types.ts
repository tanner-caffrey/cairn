import type { OAuthSession } from '@atproto/oauth-client'

/**
 * Default granular ATProto OAuth scope for Cairn applications.
 * Grants access only to image blobs and Cairn lexicon collections.
 */
export const CAIRN_OAUTH_SCOPE =
  'atproto blob:image/* repo:garden.cairn.definition repo:garden.cairn.visit repo:garden.cairn.token repo:garden.cairn.charm repo:garden.cairn.history repo:garden.cairn.tokenDisplay'

export interface CairnOAuthSession {
  did: string
  handle: string
  session: OAuthSession
}

export interface CairnOAuthClientConfig {
  clientId: string
  redirectUri?: string
  scope?: string
}

export interface SignInOptions {
  state?: string
  signal?: AbortSignal
}

export interface CairnOAuthClient {
  init(): Promise<CairnOAuthSession | undefined>
  signIn(handle: string, options?: SignInOptions): Promise<void>
  signOut(): Promise<void>
  getSession(): CairnOAuthSession | undefined
  onSessionChange(callback: (session: CairnOAuthSession | undefined) => void): () => void
}
