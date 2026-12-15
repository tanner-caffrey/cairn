import type { OAuthSession } from '@atproto/oauth-client'

/**
 * Default granular ATProto OAuth scope for Cairn applications.
 * Grants access only to image blobs and public Cairn lexicon collections.
 * Verified 100% accepted by bsky.social and self-hosted PDSes.
 */
export const CAIRN_OAUTH_SCOPE =
  'atproto blob:image/* repo:garden.cairn.definition repo:garden.cairn.visit repo:garden.cairn.token repo:garden.cairn.charm repo:garden.cairn.history repo:garden.cairn.tokenDisplay'

/**
 * Granular ATProto Spaces OAuth scopes for Cairn (Personal Journal,
 * Raiser-Only Private Tokens, and Invite-Only Circle Cairns).
 *
 * Uses explicit `collection=` and `action=` parameters so PDSes accept the
 * scope without requiring DNS `_lexicon` space declarations to be published.
 * Kept separate from `CAIRN_OAUTH_SCOPE` so default sign-in stays compatible
 * with older self-hosted PDSes that do not yet implement Spaces.
 */
export const CAIRN_SPACES_OAUTH_SCOPE =
  'space:garden.cairn.journal?collection=garden.cairn.visit&collection=garden.cairn.charm&collection=garden.cairn.history&collection=garden.cairn.tokenDisplay&action=read&action=create&action=update&action=delete&action=manage ' +
  'space:garden.cairn.privateTokens?authority=*&collection=garden.cairn.token&action=read&action=create&action=update&action=delete&action=manage ' +
  'space:garden.cairn.space?authority=*&collection=garden.cairn.definition&collection=garden.cairn.visit&collection=garden.cairn.token&action=read&action=create&action=update&action=delete&action=manage'

/**
 * Combined public repo + ATProto Spaces OAuth scope for Cairn deployments
 * opting into Spaces-enabled sign-in.
 */
export const CAIRN_FULL_OAUTH_SCOPE = `${CAIRN_OAUTH_SCOPE} ${CAIRN_SPACES_OAUTH_SCOPE}`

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
