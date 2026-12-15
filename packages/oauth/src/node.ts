import { JoseKey } from '@atproto/jwk-jose'
import { NodeOAuthClient } from '@atproto/oauth-client-node'
import type {
  NodeSavedSession,
  NodeSavedState,
  RuntimeLock,
} from '@atproto/oauth-client-node'
import { CAIRN_OAUTH_SCOPE } from './types.js'
import type {
  CairnOAuthClientConfig,
  CairnOAuthSession,
  SignInOptions,
} from './types.js'

export { CAIRN_OAUTH_SCOPE }
export type { CairnOAuthClientConfig, CairnOAuthSession, SignInOptions }
export type { NodeSavedSession, NodeSavedState, RuntimeLock }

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
  /** Private ES256 JWK (JSON string or JWK object) for confidential client auth */
  privateKeyJwk?: string | Record<string, unknown>
  /** Public JWKS URI advertised in confidential client metadata */
  jwksUri?: string
  /** Distributed lock for safe concurrent token refreshes */
  requestLock?: RuntimeLock
  /** Human-readable client application name */
  clientName?: string
  /** Client application homepage URI */
  clientUri?: string
}

function extractKid(jwk: string | Record<string, unknown>): string | undefined {
  if (typeof jwk === 'string') {
    try {
      const parsed = JSON.parse(jwk) as Record<string, unknown>
      return typeof parsed.kid === 'string' && parsed.kid.length > 0
        ? parsed.kid
        : undefined
    } catch {
      return undefined
    }
  }
  return typeof jwk.kid === 'string' && jwk.kid.length > 0 ? jwk.kid : undefined
}

export class CairnNodeOAuthClient {
  private clientPromise: Promise<NodeOAuthClient> | null = null
  private config: CairnNodeOAuthClientOptions

  constructor(config: CairnNodeOAuthClientOptions) {
    this.config = config
  }

  private isLoopback(): boolean {
    return this.config.clientId.startsWith('http://localhost')
  }

  private async initClient(): Promise<NodeOAuthClient> {
    const config = this.config
    const isLoopback = this.isLoopback()
    const scope = config.scope ?? CAIRN_OAUTH_SCOPE
    const hasPrivateKey = !isLoopback && Boolean(config.privateKeyJwk)

    const clientMetadata: Record<string, unknown> = {
      client_id: config.clientId,
      scope,
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      application_type: isLoopback ? 'native' : 'web',
      token_endpoint_auth_method: hasPrivateKey ? 'private_key_jwt' : 'none',
      dpop_bound_access_tokens: true,
    }

    if (config.redirectUri) {
      clientMetadata.redirect_uris = [config.redirectUri]
    }

    if (!isLoopback) {
      if (config.clientName) {
        clientMetadata.client_name = config.clientName
      }
      if (config.clientUri) {
        clientMetadata.client_uri = config.clientUri
      }
    }

    let keyset: JoseKey[] | undefined
    if (hasPrivateKey && config.privateKeyJwk) {
      const kid = extractKid(config.privateKeyJwk) ?? 'cairn-key-1'
      const key = await JoseKey.fromImportable(
        config.privateKeyJwk as Parameters<typeof JoseKey.fromImportable>[0],
        kid
      )
      keyset = [key]
      clientMetadata.token_endpoint_auth_signing_alg = 'ES256'
      if (config.jwksUri) {
        clientMetadata.jwks_uri = config.jwksUri
      }
    }

    return new NodeOAuthClient({
      clientMetadata: clientMetadata as never,
      keyset,
      requestLock: config.requestLock,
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

  private getClient(): Promise<NodeOAuthClient> {
    if (!this.clientPromise) {
      this.clientPromise = this.initClient().catch((err) => {
        this.clientPromise = null
        throw err
      })
    }
    return this.clientPromise
  }

  async getJwks(): Promise<NodeOAuthClient['jwks']> {
    const client = await this.getClient()
    return client.jwks
  }

  async getClientMetadata(): Promise<NodeOAuthClient['clientMetadata']> {
    const client = await this.getClient()
    return client.clientMetadata
  }

  async authorize(handle: string, options?: SignInOptions): Promise<string> {
    const client = await this.getClient()
    const url = await client.authorize(handle, {
      state: options?.state,
      signal: options?.signal,
    })
    return url.toString()
  }

  async callback(params: URLSearchParams): Promise<CairnOAuthSession> {
    const client = await this.getClient()
    const { session } = await client.callback(params)
    return {
      did: session.did,
      handle: '', // Handle resolved separately via ATProto identity
      session,
    }
  }

  async restore(did: string): Promise<CairnOAuthSession | undefined> {
    try {
      const client = await this.getClient()
      const session = await client.restore(did)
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
    const client = await this.getClient()
    await client.revoke(did)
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
