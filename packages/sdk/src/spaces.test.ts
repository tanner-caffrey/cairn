import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { AtpAgent } from '@atproto/api'
import { CairnAgent, LEXICONS } from './cairn-agent'
import {
  SPACE_TYPES,
  SpaceClient,
  buildJournalSpaceUri,
  clearSpacesSupportCache,
  supportsSpaces,
} from './spaces'
import { tokenUriToRkey } from './utils'
import type { SpaceAccountAgent } from './types'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/**
 * In-memory mock ATProto Spaces PDS handler that exercises real `@atproto/lex-space`
 * `SpaceClient`, `SpaceManager`, `MemberspacePolicyManager`, `personalspace`, and `memberspace`
 * wire requests (`com.atproto.space.*` and `com.atproto.memberspace.*`).
 */
const VALID_TEST_CIDS = [
  'bafyreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku',
  'bafyreigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi',
]
function nextMockCid(seq: number): string {
  return VALID_TEST_CIDS[seq % VALID_TEST_CIDS.length]
}

function createMockSpaceServer(did: `did:${string}:${string}` = 'did:plc:creator123') {
  type StoredSpace = {
    uri: string
    policy: Record<string, unknown>
    members: Map<string, { did: string; read: boolean; write: boolean }>
    records: Map<string, { collection: string; rkey: string; cid: string; value: Record<string, unknown> }>
  }

  const spaces = new Map<string, StoredSpace>()
  let tidSeq = 1
  const calls: Array<{ path: string; method: string; body?: unknown }> = []

  const makeKey = (collection: string, rkey: string) => `${collection}/${rkey}`

  const spaceAgent: SpaceAccountAgent = {
    did,
    fetchHandler: async (path, init) => {
      const url = new URL(path, 'https://pds.example')
      const method = init.method ?? 'GET'
      const body =
        typeof init.body === 'string' && init.body.length > 0
          ? (JSON.parse(init.body) as Record<string, unknown>)
          : undefined

      calls.push({ path: url.pathname + url.search, method, body })

      switch (url.pathname) {
        case '/xrpc/com.atproto.space.createSpace': {
          const spaceType = String(body?.spaceType)
          const skey = body?.skey ? String(body.skey) : `3kspace${String(tidSeq++).padStart(6, 'a')}`
          const uri = `at:space/${did}/${spaceType}/${skey}`
          if (spaces.has(uri)) {
            return jsonResponse({ error: 'SpaceAlreadyExists', message: 'Space already exists' }, 400)
          }
          spaces.set(uri, {
            uri,
            policy: (body?.policy as Record<string, unknown>) ?? {},
            members: new Map(),
            records: new Map(),
          })
          return jsonResponse({ space: uri })
        }

        case '/xrpc/com.atproto.space.getSpace': {
          const spaceUri = url.searchParams.get('space') ?? ''
          const space = spaces.get(spaceUri)
          if (!space) {
            return jsonResponse({ error: 'SpaceNotFound', message: 'Space not found' }, 404)
          }
          return jsonResponse({
            space: space.uri,
            policy: space.policy,
          })
        }

        case '/xrpc/com.atproto.space.createRecord': {
          const spaceUri = String(body?.space)
          const space = spaces.get(spaceUri)
          if (!space) {
            return jsonResponse({ error: 'SpaceNotFound', message: 'Space not found' }, 404)
          }
          const collection = String(body?.collection)
          const rkey = body?.rkey ? String(body.rkey) : `3krec${String(tidSeq++).padStart(8, 'a')}`
          const cid = nextMockCid(tidSeq++)
          space.records.set(makeKey(collection, rkey), {
            collection,
            rkey,
            cid,
            value: (body?.record as Record<string, unknown>) ?? {},
          })
          return jsonResponse({
            uri: `at://${did}/${collection}/${rkey}`,
            cid,
          })
        }

        case '/xrpc/com.atproto.space.putRecord': {
          const spaceUri = String(body?.space)
          const space = spaces.get(spaceUri)
          if (!space) {
            return jsonResponse({ error: 'SpaceNotFound', message: 'Space not found' }, 404)
          }
          const collection = String(body?.collection)
          const rkey = String(body?.rkey)
          const cid = nextMockCid(tidSeq++)
          space.records.set(makeKey(collection, rkey), {
            collection,
            rkey,
            cid,
            value: (body?.record as Record<string, unknown>) ?? {},
          })
          return jsonResponse({
            uri: `at://${did}/${collection}/${rkey}`,
            cid,
          })
        }

        case '/xrpc/com.atproto.space.getRecord': {
          const spaceUri = url.searchParams.get('space') ?? ''
          const collection = url.searchParams.get('collection') ?? ''
          const rkey = url.searchParams.get('rkey') ?? ''
          const space = spaces.get(spaceUri)
          if (!space) {
            return jsonResponse({ error: 'SpaceNotFound', message: 'Space not found' }, 404)
          }
          const rec = space.records.get(makeKey(collection, rkey))
          if (!rec) {
            return jsonResponse({ error: 'RecordNotFound', message: 'Record not found' }, 404)
          }
          return jsonResponse({
            uri: `at://${did}/${collection}/${rkey}`,
            cid: rec.cid,
            value: rec.value,
          })
        }

        case '/xrpc/com.atproto.space.deleteRecord': {
          const spaceUri = String(body?.space)
          const collection = String(body?.collection)
          const rkey = String(body?.rkey)
          const space = spaces.get(spaceUri)
          if (!space) {
            return jsonResponse({ error: 'SpaceNotFound', message: 'Space not found' }, 404)
          }
          space.records.delete(makeKey(collection, rkey))
          return jsonResponse({})
        }

        case '/xrpc/com.atproto.space.listRecords': {
          const spaceUri = url.searchParams.get('space') ?? ''
          const collection = url.searchParams.get('collection')
          const space = spaces.get(spaceUri)
          if (!space) {
            return jsonResponse({ error: 'SpaceNotFound', message: 'Space not found' }, 404)
          }
          const records = Array.from(space.records.values())
            .filter((r) => !collection || r.collection === collection)
            .map((r) => ({
              collection: r.collection,
              rkey: r.rkey,
              cid: r.cid,
              value: r.value,
            }))
          return jsonResponse({ records })
        }

        case '/xrpc/com.atproto.memberspace.putMembers': {
          const spaceUri = String(body?.space)
          const space = spaces.get(spaceUri)
          if (!space) {
            return jsonResponse({ error: 'SpaceNotFound', message: 'Space not found' }, 404)
          }
          const members = (body?.members as Array<{ did: string; read: boolean; write: boolean }>) ?? []
          for (const m of members) {
            space.members.set(m.did, { did: m.did, read: m.read, write: m.write })
          }
          return jsonResponse({})
        }

        case '/xrpc/com.atproto.memberspace.removeMembers': {
          const spaceUri = String(body?.space)
          const space = spaces.get(spaceUri)
          if (!space) {
            return jsonResponse({ error: 'SpaceNotFound', message: 'Space not found' }, 404)
          }
          const dids = (body?.dids as string[]) ?? []
          for (const memberDid of dids) {
            space.members.delete(memberDid)
          }
          return jsonResponse({})
        }

        case '/xrpc/com.atproto.memberspace.listMembers': {
          const spaceUri = url.searchParams.get('space') ?? ''
          const space = spaces.get(spaceUri)
          if (!space) {
            return jsonResponse({ error: 'SpaceNotFound', message: 'Space not found' }, 404)
          }
          return jsonResponse({
            members: Array.from(space.members.values()),
          })
        }

        default:
          return jsonResponse({ error: 'MethodNotImplemented', message: `Unhandled ${url.pathname}` }, 501)
      }
    },
  }

  return { spaceAgent, spaces, calls }
}

function createMockAtpAgent(did = 'did:plc:creator123'): AtpAgent {
  return {
    session: { did },
    resolveHandle: vi.fn().mockResolvedValue({ data: { did } }),
    com: {
      atproto: {
        repo: {
          getRecord: vi.fn().mockRejectedValue(new Error('RecordNotFound')),
          listRecords: vi.fn().mockResolvedValue({ data: { records: [] } }),
          createRecord: vi.fn(),
          putRecord: vi.fn(),
          deleteRecord: vi.fn(),
        },
      },
    },
  } as unknown as AtpAgent
}

describe('supportsSpaces', () => {
  beforeEach(() => {
    clearSpacesSupportCache()
  })

  it('returns true and caches when PDS responds 400 InvalidRequest to authorizeSpaceSync', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      jsonResponse({ error: 'InvalidRequest', message: 'Missing required key "space" at $' }, 400)
    )

    const first = await supportsSpaces('https://morel.us-east.host.bsky.network/', {
      fetch: mockFetch as unknown as typeof fetch,
    })
    const second = await supportsSpaces('https://morel.us-east.host.bsky.network', {
      fetch: mockFetch as unknown as typeof fetch,
    })

    expect(first).toBe(true)
    expect(second).toBe(true)
    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(mockFetch).toHaveBeenCalledWith(
      'https://morel.us-east.host.bsky.network/xrpc/com.atproto.space.authorizeSpaceSync',
      expect.objectContaining({ method: 'POST' })
    )
  })

  it('returns false cleanly for older PDSes (401/404/501), network errors, and invalid URLs', async () => {
    const authMissingFetch = vi.fn().mockResolvedValue(
      jsonResponse({ error: 'AuthMissing', message: 'Authentication Required' }, 401)
    )
    expect(
      await supportsSpaces('https://old-pds.example', {
        fetch: authMissingFetch as unknown as typeof fetch,
      })
    ).toBe(false)

    const notImplementedFetch = vi.fn().mockResolvedValue(
      jsonResponse({ error: 'MethodNotImplemented' }, 501)
    )
    expect(
      await supportsSpaces('https://legacy-pds.example', {
        fetch: notImplementedFetch as unknown as typeof fetch,
      })
    ).toBe(false)

    const failingFetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'))
    expect(
      await supportsSpaces('https://offline-pds.example', {
        fetch: failingFetch as unknown as typeof fetch,
      })
    ).toBe(false)

    expect(await supportsSpaces('not-a-url')).toBe(false)
    expect(await supportsSpaces('ftp://invalid-scheme.example')).toBe(false)
  })
})

describe('CairnAgent ATProto Spaces capabilities', () => {
  it('supports Personal Journal Space: private visits, reflections, private charms, and history', async () => {
    const { spaceAgent, spaces } = createMockSpaceServer('did:plc:pilgrim1')
    const agent = new CairnAgent({
      agent: createMockAtpAgent('did:plc:pilgrim1'),
      spaceAgent,
    })

    // Before space creation, reads degrade cleanly to empty/null
    expect(await agent.listPrivateVisits()).toEqual([])
    expect(await agent.getPrivateCharm()).toBeNull()
    expect(await agent.getPrivateCharmHistory()).toEqual([])

    const cairnUri = 'at://did:plc:keeper/garden.cairn.definition/3k2a'
    const visit = await agent.recordPrivateVisit(cairnUri, {
      reflection: 'Quiet morning by the moss.',
    })
    expect(visit.value.cairn).toBe(cairnUri)
    expect(visit.value.reflection).toBe('Quiet morning by the moss.')

    // Journal space was auto-created with personalspace policy
    const journalUri = buildJournalSpaceUri('did:plc:pilgrim1')
    expect(spaces.has(journalUri)).toBe(true)
    expect(spaces.get(journalUri)?.policy).toEqual({ $type: 'com.atproto.personalspace.policy' })

    const visits = await agent.listPrivateVisits()
    expect(visits).toHaveLength(1)
    expect(visits[0].value.reflection).toBe('Quiet morning by the moss.')

    // Accept first private charm, replace with second (archives first), then set down (archives second)
    await agent.acceptPrivateCharm(cairnUri, visit.uri, { text: 'First charm', symbol: '🌿' })
    const firstCharm = await agent.getPrivateCharm()
    expect(firstCharm?.value.content?.text).toBe('First charm')

    await agent.acceptPrivateCharm(
      'at://did:plc:keeper/garden.cairn.definition/3k2b',
      visit.uri,
      { text: 'Second charm', symbol: '🕯️' }
    )
    const secondCharm = await agent.getPrivateCharm()
    expect(secondCharm?.value.content?.text).toBe('Second charm')
    expect((await agent.getPrivateCharmHistory())).toHaveLength(1)

    await agent.setDownPrivateCharm()
    expect(await agent.getPrivateCharm()).toBeNull()
    const history = await agent.getPrivateCharmHistory()
    expect(history).toHaveLength(2)
    expect(history.map((h) => h.value.content?.text).sort()).toEqual(['First charm', 'Second charm'])
  })

  it('supports Private Creator Moderation Lists inside creator Personal Journal Space', async () => {
    const { spaceAgent } = createMockSpaceServer('did:plc:creator123')
    const agent = new CairnAgent({
      agent: createMockAtpAgent('did:plc:creator123'),
      spaceAgent,
    })

    const cairnA = 'at://did:plc:creator123/garden.cairn.definition/3ka'
    const cairnB = 'at://did:plc:creator123/garden.cairn.definition/3kb'
    const token1 = 'at://did:plc:visitor1/garden.cairn.token/3kt1'
    const token2 = 'at://did:plc:visitor2/garden.cairn.token/3kt2'

    const rec1 = await agent.setPrivateTokenDisplay(cairnA, token1, 'hidden')
    expect(rec1.uri).toContain(tokenUriToRkey(token1))
    expect(rec1.value.status).toBe('hidden')

    await agent.setPrivateTokenDisplay(cairnB, token2, 'shown')

    const all = await agent.listPrivateTokenDisplays()
    expect(all).toHaveLength(2)

    const forA = await agent.listPrivateTokenDisplays(cairnA)
    expect(forA).toHaveLength(1)
    expect(forA[0].value.token).toBe(token1)
    expect(forA[0].value.status).toBe('hidden')

    // Rejects moderating another creator's cairn
    await expect(
      agent.setPrivateTokenDisplay(
        'at://did:plc:other/garden.cairn.definition/3kx',
        token1,
        'hidden'
      )
    ).rejects.toThrow('Cannot moderate tokens for a cairn owned by another user')
  })

  it('supports "For the Raiser\'s Eyes Only" Private Token Spaces', async () => {
    const creatorServer = createMockSpaceServer('did:plc:creator123')
    const creatorAgent = new CairnAgent({
      agent: createMockAtpAgent('did:plc:creator123'),
      spaceAgent: creatorServer.spaceAgent,
    })

    const cairnUri = 'at://did:plc:creator123/garden.cairn.definition/3ka'
    const spaceUri = await creatorAgent.createPrivateTokenSpace(cairnUri)
    expect(spaceUri).toMatch(new RegExp(`^at:space/did:plc:creator123/${SPACE_TYPES.privateTokens}/`))
    expect(creatorServer.spaces.get(spaceUri)?.policy).toEqual({
      $type: 'com.atproto.memberspace.policy',
      publicRead: false,
      publicWrite: true,
    })

    // Visitor writes private token to their own repo in the space and reads it back
    const visitorServer = createMockSpaceServer('did:plc:visitor999')
    // Seed space reference on visitor's PDS mock so createRecord/listRecords target visitor's repo
    visitorServer.spaces.set(spaceUri, {
      uri: spaceUri,
      policy: { $type: 'com.atproto.memberspace.policy', publicRead: false, publicWrite: true },
      members: new Map(),
      records: new Map(),
    })
    const visitorAgent = new CairnAgent({
      agent: createMockAtpAgent('did:plc:visitor999'),
      spaceAgent: visitorServer.spaceAgent,
    })

    const created = await visitorAgent.leavePrivateToken(
      spaceUri,
      cairnUri,
      { $type: 'text', text: 'For your eyes only — thank you.' },
      'at://did:plc:visitor999/garden.cairn.visit/3kv1'
    )
    expect(created.authorDid).toBe('did:plc:visitor999')
    expect(created.spaceUri).toBe(spaceUri)
    expect(created.value.content).toEqual({ $type: 'text', text: 'For your eyes only — thank you.' })

    const ownTokens = await visitorAgent.listPrivateTokens(spaceUri)
    expect(ownTokens).toHaveLength(1)
    expect(ownTokens[0].value.content).toEqual({ $type: 'text', text: 'For your eyes only — thank you.' })

    // Authority reads all writers' tokens via SpaceClient.prototype.allRecords()
    const allRecordsSpy = vi
      .spyOn(SpaceClient.prototype, 'allRecords')
      .mockImplementationOnce(async function* () {
        yield {
          repo: 'did:plc:visitor999',
          rkey: created.rkey,
          cid: { toString: () => 'bafyreitoken1' },
          collection: LEXICONS.token,
          valid: true,
          record: created.value,
        } as never
      })

    const raiserTokens = await creatorAgent.listPrivateTokens(spaceUri)
    expect(raiserTokens).toHaveLength(1)
    expect(raiserTokens[0].authorDid).toBe('did:plc:visitor999')
    expect(raiserTokens[0].cid).toBe('bafyreitoken1')
    allRecordsSpy.mockRestore()
  })

  it('supports Invite-Only / Circle Cairns with member management', async () => {
    const { spaceAgent, spaces } = createMockSpaceServer('did:plc:creator123')
    const agent = new CairnAgent({
      agent: createMockAtpAgent('did:plc:creator123'),
      spaceAgent,
    })

    const result = await agent.createCircleCairn(
      {
        name: 'family-memorial',
        title: 'Family Memorial',
        description: 'Just for us.',
        theme: { preset: 'hearth' },
      },
      ['did:plc:sister1', 'did:plc:brother2', 'did:plc:creator123']
    )

    expect(result.spaceUri).toMatch(new RegExp(`^at:space/did:plc:creator123/${SPACE_TYPES.circle}/`))
    expect(result.cairn.value.visibility).toBe('private')
    expect(result.cairn.value.spaceUri).toBe(result.spaceUri)
    expect(result.members).toHaveLength(2)
    expect(spaces.get(result.spaceUri)?.policy).toEqual({
      $type: 'com.atproto.memberspace.policy',
      publicRead: false,
      publicWrite: false,
    })

    // Read Circle cairn back
    const fetched = await agent.getCircleCairn(result.spaceUri)
    expect(fetched?.value.title).toBe('Family Memorial')
    expect(fetched?.value.visibility).toBe('private')

    // Add, list, and remove members
    await agent.addCircleMember(result.spaceUri, 'did:plc:cousin3', { read: true, write: false })
    const membersAfterAdd = await agent.listCircleMembers(result.spaceUri)
    expect(membersAfterAdd).toHaveLength(3)
    expect(membersAfterAdd.find((m) => m.did === 'did:plc:cousin3')).toEqual({
      did: 'did:plc:cousin3',
      read: true,
      write: false,
    })

    await agent.removeCircleMember(result.spaceUri, 'did:plc:brother2')
    const membersAfterRemove = await agent.listCircleMembers(result.spaceUri)
    expect(membersAfterRemove.map((m) => m.did).sort()).toEqual([
      'did:plc:cousin3',
      'did:plc:sister1',
    ])
  })

  it('exports full portable user data including private Space records when available and skips gracefully otherwise', async () => {
    const mockAtp = createMockAtpAgent('did:plc:creator123')
    vi.mocked(mockAtp.com.atproto.repo.listRecords).mockImplementation(async (params) => {
      if (params?.collection === LEXICONS.definition) {
        return {
          data: {
            records: [
              {
                uri: 'at://did:plc:creator123/garden.cairn.definition/3k1',
                cid: 'cid-def',
                value: {
                  $type: LEXICONS.definition,
                  name: 'pine-ridge',
                  title: 'Pine Ridge',
                  createdAt: '2026-12-14T00:00:00Z',
                },
              },
            ],
          },
        } as never
      }
      return { data: { records: [] } } as never
    })

    // 1. Without SpaceAgent -> gracefully skips privateData with spacesSupported: false
    const publicOnlyAgent = new CairnAgent({ agent: mockAtp })
    const publicExport = await publicOnlyAgent.exportUserData()
    expect(publicExport.did).toBe('did:plc:creator123')
    expect(publicExport.cairns).toHaveLength(1)
    expect(publicExport.spacesSupported).toBe(false)
    expect(publicExport.privateData).toBeUndefined()

    // 2. With SpaceAgent -> includes private journal Space records
    const { spaceAgent } = createMockSpaceServer('did:plc:creator123')
    const fullAgent = new CairnAgent({ agent: mockAtp, spaceAgent })
    await fullAgent.recordPrivateVisit('at://did:plc:creator123/garden.cairn.definition/3k1', {
      reflection: 'Private note',
    })
    await fullAgent.acceptPrivateCharm(
      'at://did:plc:creator123/garden.cairn.definition/3k1',
      'at://did:plc:creator123/garden.cairn.visit/3kv',
      { text: 'Private charm', symbol: '✨' }
    )

    const fullExport = await fullAgent.exportUserData()
    expect(fullExport.spacesSupported).toBe(true)
    expect(fullExport.privateData?.journalSpaceUri).toBe(
      buildJournalSpaceUri('did:plc:creator123')
    )
    expect(fullExport.privateData?.visits).toHaveLength(1)
    expect(fullExport.privateData?.charm?.value.content?.text).toBe('Private charm')
  })
})
