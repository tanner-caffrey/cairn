import type { OAuthSession } from '@atproto/oauth-client'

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
