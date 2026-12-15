/**
 * @cairn-garden/oauth
 *
 * OAuth helpers for Cairn applications on ATProto
 *
 * Usage (Browser):
 *   import { createBrowserOAuthClient } from '@cairn-garden/oauth/browser'
 *
 *   const oauth = createBrowserOAuthClient({
 *     clientId: 'https://cairn.garden/client-metadata.json'
 *   })
 *
 *   // Initialize (restores session or handles callback)
 *   const session = await oauth.init()
 *
 *   // Sign in
 *   await oauth.signIn('alice.bsky.social')
 *
 * Usage (Node/Server):
 *   import { createNodeOAuthClient, createMemoryStore } from '@cairn-garden/oauth/node'
 *
 *   const oauth = createNodeOAuthClient({
 *     clientId: 'https://cairn.garden/oauth-client-metadata.json',
 *     redirectUri: 'https://cairn.garden/api/auth/callback',
 *     sessionStore: createMemoryStore(),
 *     stateStore: createMemoryStore(),
 *   })
 *
 *   // Get authorization URL
 *   const url = await oauth.authorize('alice.bsky.social')
 *
 *   // Handle callback
 *   const session = await oauth.callback(params)
 */

export {
  CAIRN_OAUTH_SCOPE,
  CAIRN_SPACES_OAUTH_SCOPE,
  CAIRN_FULL_OAUTH_SCOPE,
} from './types.js'
export type {
  CairnOAuthClientConfig,
  CairnOAuthSession,
  SignInOptions,
  CairnOAuthClient,
} from './types.js'
