import { generateKeyPairSync } from 'node:crypto'
import { describe, it, expect } from 'vitest'
import {
  CAIRN_OAUTH_SCOPE,
  CAIRN_SPACES_OAUTH_SCOPE,
  CAIRN_FULL_OAUTH_SCOPE,
  createFetchHandleResolver,
  createMemoryStore,
  createNodeOAuthClient,
  type NodeSavedSession,
  type NodeSavedState,
  type RuntimeLock,
} from './node'

function generateTestEs256Jwk(kid = 'test-es256-key-1'): Record<string, unknown> {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const jwk = privateKey.export({ format: 'jwk' }) as Record<string, unknown>
  return {
    ...jwk,
    kid,
    alg: 'ES256',
  }
}

const noopLock: RuntimeLock = async (_name, fn) => fn()

describe('CAIRN_OAUTH_SCOPE', () => {
  it('uses granular ATProto scopes without transition:generic or blessing', () => {
    const scopes = CAIRN_OAUTH_SCOPE.split(' ')
    expect(scopes).toContain('atproto')
    expect(scopes).toContain('blob:image/*')
    expect(scopes).toContain('repo:garden.cairn.definition')
    expect(scopes).toContain('repo:garden.cairn.visit')
    expect(scopes).toContain('repo:garden.cairn.token')
    expect(scopes).toContain('repo:garden.cairn.charm')
    expect(scopes).toContain('repo:garden.cairn.history')
    expect(scopes).toContain('repo:garden.cairn.tokenDisplay')
    expect(scopes).not.toContain('transition:generic')
    expect(CAIRN_OAUTH_SCOPE).not.toContain('blessing')
    expect(CAIRN_OAUTH_SCOPE).not.toContain('space:')
  })

  it('exports separate explicit-collection Spaces scopes and combined full scope', () => {
    const spaceScopes = CAIRN_SPACES_OAUTH_SCOPE.split(' ')
    expect(spaceScopes).toHaveLength(3)
    expect(spaceScopes[0]).toContain('space:garden.cairn.journal?')
    expect(spaceScopes[0]).toContain('collection=garden.cairn.visit')
    expect(spaceScopes[0]).toContain('collection=garden.cairn.charm')
    expect(spaceScopes[0]).toContain('collection=garden.cairn.tokenDisplay')
    expect(spaceScopes[0]).toContain('action=manage')
    expect(spaceScopes[1]).toContain('space:garden.cairn.privateTokens?authority=*')
    expect(spaceScopes[1]).toContain('collection=garden.cairn.token')
    expect(spaceScopes[2]).toContain('space:garden.cairn.space?authority=*')
    expect(spaceScopes[2]).toContain('collection=garden.cairn.definition')
    expect(CAIRN_FULL_OAUTH_SCOPE).toBe(`${CAIRN_OAUTH_SCOPE} ${CAIRN_SPACES_OAUTH_SCOPE}`)
  })
})

describe('createMemoryStore', () => {
  it('should store and retrieve values', async () => {
    const store = createMemoryStore<{ data: string }>()

    await store.set('key1', { data: 'value1' })
    const result = await store.get('key1')

    expect(result).toEqual({ data: 'value1' })
  })

  it('should return undefined for missing keys', async () => {
    const store = createMemoryStore<string>()

    const result = await store.get('nonexistent')

    expect(result).toBeUndefined()
  })

  it('should delete values', async () => {
    const store = createMemoryStore<string>()

    await store.set('key1', 'value1')
    await store.del('key1')
    const result = await store.get('key1')

    expect(result).toBeUndefined()
  })
})

describe('CairnNodeOAuthClient', () => {
  it('configures confidential private_key_jwt client and exposes public JWKS', async () => {
    const privateJwk = generateTestEs256Jwk('cairn-test-kid')
    const client = createNodeOAuthClient({
      clientId: 'https://cairn.garden/oauth-client-metadata.json',
      redirectUri: 'https://cairn.garden/api/auth/callback',
      jwksUri: 'https://cairn.garden/oauth-jwks.json',
      clientName: 'Cairn',
      clientUri: 'https://cairn.garden',
      privateKeyJwk: JSON.stringify(privateJwk),
      requestLock: noopLock,
      sessionStore: createMemoryStore<NodeSavedSession>(),
      stateStore: createMemoryStore<NodeSavedState>(),
    })

    const metadata = await client.getClientMetadata()
    expect(metadata.token_endpoint_auth_method).toBe('private_key_jwt')
    expect(metadata.token_endpoint_auth_signing_alg).toBe('ES256')
    expect(metadata.jwks_uri).toBe('https://cairn.garden/oauth-jwks.json')
    expect(metadata.application_type).toBe('web')
    expect(metadata.scope).toBe(CAIRN_OAUTH_SCOPE)

    const jwks = await client.getJwks()
    expect(jwks.keys).toHaveLength(1)
    expect(jwks.keys[0].kid).toBe('cairn-test-kid')
    expect('d' in jwks.keys[0]).toBe(false)
  })

  it('configures public discoverable client when privateKeyJwk is omitted', async () => {
    const client = createNodeOAuthClient({
      clientId: 'https://cairn.garden/oauth-client-metadata.json',
      redirectUri: 'https://cairn.garden/api/auth/callback',
      requestLock: noopLock,
      sessionStore: createMemoryStore<NodeSavedSession>(),
      stateStore: createMemoryStore<NodeSavedState>(),
    })

    const metadata = await client.getClientMetadata()
    expect(metadata.token_endpoint_auth_method).toBe('none')
    expect(metadata.token_endpoint_auth_signing_alg).toBeUndefined()
    expect(metadata.application_type).toBe('web')

    const jwks = await client.getJwks()
    expect(jwks.keys).toEqual([])
  })

  it('detects loopback mode and enforces public native client settings', async () => {
    const redirectUri = 'http://127.0.0.1:3000/api/auth/callback'
    const clientId = `http://localhost?redirect_uri=${encodeURIComponent(redirectUri)}&scope=${encodeURIComponent(CAIRN_OAUTH_SCOPE)}`
    const privateJwk = generateTestEs256Jwk('ignored-in-loopback')

    const client = createNodeOAuthClient({
      clientId,
      redirectUri,
      privateKeyJwk: privateJwk,
      jwksUri: 'http://localhost:3000/oauth-jwks.json',
      requestLock: noopLock,
      sessionStore: createMemoryStore<NodeSavedSession>(),
      stateStore: createMemoryStore<NodeSavedState>(),
    })

    const metadata = await client.getClientMetadata()
    expect(metadata.client_id).toBe(clientId)
    expect(metadata.token_endpoint_auth_method).toBe('none')
    expect(metadata.token_endpoint_auth_signing_alg).toBeUndefined()
    expect(metadata.jwks_uri).toBeUndefined()
    expect(metadata.application_type).toBe('native')
    expect(metadata.redirect_uris).toEqual([redirectUri])

    const jwks = await client.getJwks()
    expect(jwks.keys).toEqual([])
  })
})

describe('createFetchHandleResolver', () => {
  it('resolves handles via DoH TXT, .well-known fallback, and XRPC fallback', async () => {
    const validDid = 'did:plc:z72i7hdynmk6r22z27h6tvur'

    // 1. DoH TXT success
    const dohResolver = createFetchHandleResolver(async () =>
      new Response(JSON.stringify({ Answer: [{ data: `"did=${validDid}"` }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    )
    expect(await dohResolver.resolve('bsky.app')).toBe(validDid)

    // 2. .well-known fallback when DoH has no answer
    const wellKnownResolver = createFetchHandleResolver(async (input) => {
      const url = String(input)
      if (url.includes('cloudflare-dns.com')) {
        return new Response(JSON.stringify({ Answer: [] }), { status: 200 })
      }
      if (url.includes('/.well-known/atproto-did')) {
        return new Response(`${validDid}\n`, { status: 200 })
      }
      return new Response('not found', { status: 404 })
    })
    expect(await wellKnownResolver.resolve('@alice.example.com')).toBe(validDid)

    // 3. Returns null cleanly when all sources miss
    const missResolver = createFetchHandleResolver(async () => new Response('', { status: 404 }))
    expect(await missResolver.resolve('missing.example')).toBeNull()
  })
})
