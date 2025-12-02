import { NodeOAuthClient } from '@atproto/oauth-client-node'
import type { NodeSavedSession, NodeSavedState } from '@atproto/oauth-client-node'
import type {
  CairnOAuthClientConfig,
  CairnOAuthSession,
  SignInOptions,
} from './types.js'

export type { CairnOAuthClientConfig, CairnOAuthSession, SignInOptions }
export type { NodeSavedSession, NodeSavedState }

export interface SessionStore {
  get(key: string): Promise<NodeSavedSession | undefined>
  set(key: string, value: NodeSavedSession): Promise<void>
  del(key: string): Promise<void>
}

export interface StateStore {
  get(key: string): Promise<NodeSavedState | undefined>
  set(key: string, value: NodeSavedState): Promise<void>
  del(key: string): Promise<void>
}

export interface CairnNodeOAuthClientOptions extends CairnOAuthClientConfig {
  sessionStore: SessionStore
  stateStore: StateStore
}

export class CairnNodeOAuthClient {
  private client: NodeOAuthClient
  private config: CairnNodeOAuthClientOptions

  constructor(config: CairnNodeOAuthClientOptions) {
    this.config = config
    const clientMetadata: Record<string, unknown> = {
      client_id: config.clientId,
      scope: config.scope ?? 'atproto transition:generic',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      application_type: 'web',
      token_endpoint_auth_method: 'none',
      dpop_bound_access_tokens: true,
    }
    if (config.redirectUri) {
      clientMetadata.redirect_uris = [config.redirectUri]
    }

    this.client = new NodeOAuthClient({
      clientMetadata: clientMetadata as never,
      stateStore: {
        async get(key: string) {
          return config.stateStore.get(key)
        },
        async set(key: string, value: NodeSavedState) {
          await config.stateStore.set(key, value)
        },
        async del(key: string) {
          await config.stateStore.del(key)
        },
      },
      sessionStore: {
        async get(key: string) {
          return config.sessionStore.get(key)
        },
        async set(key: string, value: NodeSavedSession) {
          await config.sessionStore.set(key, value)
        },
        async del(key: string) {
          await config.sessionStore.del(key)
        },
      },
    })
  }

  async authorize(handle: string, options?: SignInOptions): Promise<string> {
    const url = await this.client.authorize(handle, {
      state: options?.state,
      signal: options?.signal,
    })
    return url.toString()
  }

  async callback(params: URLSearchParams): Promise<CairnOAuthSession> {
    const { session } = await this.client.callback(params)
    return {
      did: session.did,
      handle: '', // Handle resolved separately via ATProto identity
      session,
    }
  }

  async restore(did: string): Promise<CairnOAuthSession | undefined> {
    try {
      const session = await this.client.restore(did)
      return {
        did: session.did,
        handle: '', // Handle resolved separately via ATProto identity
        session,
      }
    } catch {
      return undefined
    }
  }

  async revoke(did: string): Promise<void> {
    await this.client.revoke(did)
  }
}

export function createNodeOAuthClient(
  config: CairnNodeOAuthClientOptions
): CairnNodeOAuthClient {
  return new CairnNodeOAuthClient(config)
}

/**
 * Simple in-memory store for development/testing.
 * For production, use a persistent store (Redis, database, etc.)
 */
export function createMemoryStore<T>(): {
  get(key: string): Promise<T | undefined>
  set(key: string, value: T): Promise<void>
  del(key: string): Promise<void>
} {
  const store = new Map<string, T>()
  return {
    async get(key: string) {
      return store.get(key)
    },
    async set(key: string, value: T) {
      store.set(key, value)
    },
    async del(key: string) {
      store.delete(key)
    },
  }
}
