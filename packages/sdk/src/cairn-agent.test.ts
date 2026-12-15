import { createHash } from 'node:crypto'
import { describe, it, expect, vi } from 'vitest'
import { CairnAgent, LEXICONS, parseAtUri } from './cairn-agent'
import { tokenUriToRkey } from './utils'
import type { AtpAgent } from '@atproto/api'

function createMockAgent(overrides: Partial<AtpAgent> = {}): AtpAgent {
  return {
    session: { did: 'did:plc:test123' },
    resolveHandle: vi.fn().mockResolvedValue({ data: { did: 'did:plc:resolved' } }),
    com: {
      atproto: {
        repo: {
          getRecord: vi.fn(),
          listRecords: vi.fn().mockResolvedValue({ data: { records: [] } }),
          createRecord: vi.fn(),
          putRecord: vi.fn(),
          deleteRecord: vi.fn(),
        },
      },
    },
    ...overrides,
  } as unknown as AtpAgent
}

describe('parseAtUri', () => {
  it('parses standard repo AT URIs', () => {
    const parsed = parseAtUri('at://did:plc:abc123/garden.cairn.definition/3k2a')
    expect(parsed).toEqual({
      isSpace: false,
      repo: 'did:plc:abc123',
      authority: 'did:plc:abc123',
      collection: 'garden.cairn.definition',
      rkey: '3k2a',
    })
  })

  it('parses at:space URIs without throwing', () => {
    const parsed = parseAtUri('at:space/did:plc:abc123/garden.cairn.charm/self')
    expect(parsed).toEqual({
      isSpace: true,
      authority: 'did:plc:abc123',
      type: 'garden.cairn.charm',
      skey: 'self',
      repo: 'did:plc:abc123',
      collection: 'garden.cairn.charm',
      rkey: 'self',
    })
  })

  it('parses 6-segment at:space record URIs without throwing', () => {
    const parsed = parseAtUri(
      'at:space/did:plc:abc123/garden.cairn.space/3kskey/garden.cairn.definition/self'
    )
    expect(parsed).toEqual({
      isSpace: true,
      authority: 'did:plc:abc123',
      type: 'garden.cairn.space',
      skey: '3kskey',
      repo: 'did:plc:abc123',
      collection: 'garden.cairn.definition',
      rkey: 'self',
    })
  })

  it('throws on invalid URIs', () => {
    expect(() => parseAtUri('https://example.com/foo')).toThrow('Invalid AT URI')
    expect(() => parseAtUri('at://did:plc:abc123/only-two')).toThrow('Invalid AT URI')
    expect(() => parseAtUri('at:space/did:plc:abc123/only-two')).toThrow('Invalid AT URI')
  })
})

describe('tokenUriToRkey', () => {
  it('produces deterministic SHA-256 hex matching node:crypto', () => {
    const samples = [
      'at://did:plc:visitor1/garden.cairn.token/3kxyz123',
      'at://did:plc:visitor2/garden.cairn.token/unicode-🌿-key',
      'at:space/did:plc:visitor3/garden.cairn.token/skey999',
    ]

    for (const uri of samples) {
      const expected = createHash('sha256').update(uri).digest('hex')
      const actual = tokenUriToRkey(uri)
      expect(actual).toBe(expected)
      expect(actual).toMatch(/^[0-9a-f]{64}$/)
    }
  })
})

describe('CairnAgent', () => {
  describe('constructor', () => {
    it('should create an agent with session', () => {
      const mockAgent = createMockAgent()
      const agent = new CairnAgent({ agent: mockAgent })
      expect(agent.did).toBe('did:plc:test123')
    })

    it('should return undefined did when no session', () => {
      const mockAgent = createMockAgent({ session: undefined })
      const agent = new CairnAgent({ agent: mockAgent })
      expect(agent.did).toBeUndefined()
    })
  })

  describe('getCairn', () => {
    it('should find cairn by name on first page', async () => {
      const mockAgent = createMockAgent()
      const cairnRecord = {
        uri: 'at://did:plc:resolved/garden.cairn.definition/abc123',
        cid: 'cid123',
        value: {
          $type: 'garden.cairn.definition',
          name: 'test-cairn',
          title: 'Test Cairn',
          createdAt: '2024-01-01T00:00:00Z',
        },
      }

      vi.mocked(mockAgent.com.atproto.repo.listRecords).mockResolvedValue({
        data: { records: [cairnRecord] },
      } as never)

      const agent = new CairnAgent({ agent: mockAgent })
      const result = await agent.getCairn('@alice.bsky.social', 'test-cairn')

      expect(result).not.toBeNull()
      expect(result?.value.name).toBe('test-cairn')
      expect(result?.value.title).toBe('Test Cairn')
    })

    it('should paginate across multiple listCairns pages via cursor', async () => {
      const mockAgent = createMockAgent()
      const page1Record = {
        uri: 'at://did:plc:resolved/garden.cairn.definition/aaa',
        cid: 'cid1',
        value: {
          $type: 'garden.cairn.definition',
          name: 'first-cairn',
          title: 'First Cairn',
          createdAt: '2024-01-01T00:00:00Z',
        },
      }
      const page2Record = {
        uri: 'at://did:plc:resolved/garden.cairn.definition/bbb',
        cid: 'cid2',
        value: {
          $type: 'garden.cairn.definition',
          name: 'deep-cairn',
          title: 'Deep Cairn',
          createdAt: '2024-01-02T00:00:00Z',
        },
      }

      vi.mocked(mockAgent.com.atproto.repo.listRecords)
        .mockResolvedValueOnce({
          data: { records: [page1Record], cursor: 'cursor-page-2' },
        } as never)
        .mockResolvedValueOnce({
          data: { records: [page2Record] },
        } as never)

      const agent = new CairnAgent({ agent: mockAgent })
      const result = await agent.getCairn('did:plc:resolved', 'deep-cairn')

      expect(result?.uri).toBe(page2Record.uri)
      expect(result?.value.title).toBe('Deep Cairn')
      expect(mockAgent.com.atproto.repo.listRecords).toHaveBeenCalledTimes(2)
      expect(mockAgent.com.atproto.repo.listRecords).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ cursor: 'cursor-page-2' })
      )
    })

    it('should return null when cairn not found across all pages', async () => {
      const mockAgent = createMockAgent()
      vi.mocked(mockAgent.com.atproto.repo.listRecords)
        .mockResolvedValueOnce({
          data: { records: [], cursor: 'c1' },
        } as never)
        .mockResolvedValueOnce({
          data: { records: [] },
        } as never)

      const agent = new CairnAgent({ agent: mockAgent })
      const result = await agent.getCairn('@alice.bsky.social', 'nonexistent')

      expect(result).toBeNull()
      expect(mockAgent.com.atproto.repo.listRecords).toHaveBeenCalledTimes(2)
    })
  })

  describe('getCairnByUri', () => {
    it('should return cairn for standard AT URI', async () => {
      const mockAgent = createMockAgent()
      vi.mocked(mockAgent.com.atproto.repo.getRecord).mockResolvedValue({
        data: {
          cid: 'cid1',
          value: {
            $type: 'garden.cairn.definition',
            name: 'moss-stone',
            title: 'Moss Stone',
            createdAt: '2024-01-01T00:00:00Z',
          },
        },
      } as never)

      const agent = new CairnAgent({ agent: mockAgent })
      const uri = 'at://did:plc:creator/garden.cairn.definition/tid1'
      const result = await agent.getCairnByUri(uri)

      expect(result?.uri).toBe(uri)
      expect(result?.value.title).toBe('Moss Stone')
    })

    it('should return null for at:space definition URI without crashing', async () => {
      const mockAgent = createMockAgent()
      const agent = new CairnAgent({ agent: mockAgent })

      const result = await agent.getCairnByUri('at:space/did:plc:creator/garden.cairn.definition/skey1')
      expect(result).toBeNull()
      expect(mockAgent.com.atproto.repo.getRecord).not.toHaveBeenCalled()
    })

    it('should throw when URI collection is not a cairn definition', async () => {
      const mockAgent = createMockAgent()
      const agent = new CairnAgent({ agent: mockAgent })

      await expect(
        agent.getCairnByUri('at://did:plc:creator/garden.cairn.token/tid1')
      ).rejects.toThrow(`Invalid cairn URI: expected ${LEXICONS.definition}`)
    })
  })

  describe('createCairn', () => {
    it('should create a cairn with required fields', async () => {
      const mockAgent = createMockAgent()
      vi.mocked(mockAgent.com.atproto.repo.createRecord).mockResolvedValue({
        data: {
          uri: 'at://did:plc:test123/garden.cairn.definition/tid123',
          cid: 'cid123',
        },
      } as never)

      const agent = new CairnAgent({ agent: mockAgent })
      const result = await agent.createCairn({
        name: 'my-cairn',
        title: 'My Cairn',
      })

      expect(result.uri).toBe('at://did:plc:test123/garden.cairn.definition/tid123')
      expect(result.value.name).toBe('my-cairn')
      expect(result.value.title).toBe('My Cairn')
      expect(result.value.$type).toBe('garden.cairn.definition')
    })

    it('should create a cairn with tags, token config, charm config, and hearth theme', async () => {
      const mockAgent = createMockAgent()
      vi.mocked(mockAgent.com.atproto.repo.createRecord).mockResolvedValue({
        data: {
          uri: 'at://did:plc:test123/garden.cairn.definition/tid123',
          cid: 'cid123',
        },
      } as never)

      const agent = new CairnAgent({ agent: mockAgent })
      const result = await agent.createCairn({
        name: 'tagged-cairn',
        title: 'Tagged Cairn',
        tags: ['memorial', 'sacred'],
        tokenConfig: {
          defaultSymbol: 'candle',
          allowText: true,
          allowImage: false,
          allowLink: false,
          visitorChoosesSymbol: true,
        },
        charmConfig: {
          enabled: true,
          trigger: 'on-either',
          text: 'Warmth by the hearth',
          symbol: '🕯️',
        },
        theme: {
          preset: 'hearth',
        },
      })

      expect(result.value.tags).toEqual(['memorial', 'sacred'])
      expect(result.value.tokenConfig?.defaultSymbol).toBe('candle')
      expect(result.value.charmConfig?.text).toBe('Warmth by the hearth')
      expect(result.value.theme?.preset).toBe('hearth')
    })

    it('should reject duplicate slug for the same creator', async () => {
      const mockAgent = createMockAgent()
      vi.mocked(mockAgent.com.atproto.repo.listRecords).mockResolvedValue({
        data: {
          records: [
            {
              uri: 'at://did:plc:test123/garden.cairn.definition/existing',
              cid: 'cid-existing',
              value: {
                $type: 'garden.cairn.definition',
                name: 'duplicate-slug',
                title: 'Already Raised',
                createdAt: '2024-01-01T00:00:00Z',
              },
            },
          ],
        },
      } as never)

      const agent = new CairnAgent({ agent: mockAgent })
      await expect(
        agent.createCairn({ name: 'duplicate-slug', title: 'Another One' })
      ).rejects.toThrow('A cairn with slug "duplicate-slug" already exists')
      expect(mockAgent.com.atproto.repo.createRecord).not.toHaveBeenCalled()
    })

    it('should throw when not logged in', async () => {
      const mockAgent = createMockAgent({ session: undefined })
      const agent = new CairnAgent({ agent: mockAgent })

      await expect(
        agent.createCairn({ name: 'test', title: 'Test' })
      ).rejects.toThrow('Not logged in')
    })
  })

  describe('visit', () => {
    it('should create a visit record', async () => {
      const mockAgent = createMockAgent()
      vi.mocked(mockAgent.com.atproto.repo.createRecord).mockResolvedValue({
        data: {
          uri: 'at://did:plc:test123/garden.cairn.visit/tid123',
          cid: 'cid123',
        },
      } as never)

      const agent = new CairnAgent({ agent: mockAgent })
      const cairnUri = 'at://did:plc:creator/garden.cairn.definition/cairn123'
      const result = await agent.visit(cairnUri)

      expect(result.value.cairn).toBe(cairnUri)
      expect(result.value.$type).toBe('garden.cairn.visit')
    })
  })

  describe('leaveToken', () => {
    it('should create a token record linked to a visit', async () => {
      const mockAgent = createMockAgent()
      vi.mocked(mockAgent.com.atproto.repo.createRecord).mockResolvedValue({
        data: {
          uri: 'at://did:plc:test123/garden.cairn.token/tid123',
          cid: 'cid123',
        },
      } as never)

      const agent = new CairnAgent({ agent: mockAgent })
      const cairnUri = 'at://did:plc:creator/garden.cairn.definition/cairn123'
      const visitUri = 'at://did:plc:test123/garden.cairn.visit/visit123'
      const result = await agent.leaveToken(cairnUri, visitUri, {
        content: { $type: 'text', text: 'I was here' },
      })

      expect(result.value.cairn).toBe(cairnUri)
      expect(result.value.visit).toBe(visitUri)
      expect(result.value.content).toEqual({ $type: 'text', text: 'I was here' })
      expect(result.value.$type).toBe('garden.cairn.token')
    })
  })

  describe('charms', () => {
    it('should return current charm from garden.cairn.charm', async () => {
      const mockAgent = createMockAgent()
      vi.mocked(mockAgent.com.atproto.repo.getRecord).mockResolvedValue({
        data: {
          cid: 'cid123',
          value: {
            $type: 'garden.cairn.charm',
            cairn: 'at://did:plc:creator/garden.cairn.definition/cairn123',
            content: { text: 'Peace be with you', symbol: '🕯️' },
            receivedAt: '2024-01-01T00:00:00Z',
          },
        },
      } as never)

      const agent = new CairnAgent({ agent: mockAgent })
      const result = await agent.getCharm()

      expect(result).not.toBeNull()
      expect(result?.uri).toBe('at://did:plc:test123/garden.cairn.charm/self')
      expect(result?.value.content?.text).toBe('Peace be with you')
      expect(mockAgent.com.atproto.repo.getRecord).toHaveBeenCalledWith({
        repo: 'did:plc:test123',
        collection: 'garden.cairn.charm',
        rkey: 'self',
      })
    })

    it('should return null when no charm is carried', async () => {
      const mockAgent = createMockAgent()
      vi.mocked(mockAgent.com.atproto.repo.getRecord).mockRejectedValue(
        new Error('RecordNotFound')
      )

      const agent = new CairnAgent({ agent: mockAgent })
      const result = await agent.getCharm()

      expect(result).toBeNull()
    })

    it('should accept a charm and archive any previous charm to history', async () => {
      const mockAgent = createMockAgent()
      vi.mocked(mockAgent.com.atproto.repo.getRecord).mockResolvedValue({
        data: {
          cid: 'cid-old',
          value: {
            $type: 'garden.cairn.charm',
            cairn: 'at://did:plc:old/garden.cairn.definition/old1',
            content: { text: 'Old charm', symbol: '🌿' },
            receivedAt: '2024-01-01T00:00:00Z',
          },
        },
      } as never)
      vi.mocked(mockAgent.com.atproto.repo.createRecord).mockResolvedValue({
        data: { uri: 'at://did:plc:test123/garden.cairn.history/h1', cid: 'cid-h1' },
      } as never)
      vi.mocked(mockAgent.com.atproto.repo.putRecord).mockResolvedValue({
        data: { uri: 'at://did:plc:test123/garden.cairn.charm/self', cid: 'cid-new' },
      } as never)

      const agent = new CairnAgent({ agent: mockAgent })
      await agent.acceptCharm(
        'at://did:plc:creator/garden.cairn.definition/new1',
        'at://did:plc:test123/garden.cairn.visit/v1',
        { text: 'New charm', symbol: '✦' },
        'at://did:plc:test123/garden.cairn.token/t1'
      )

      expect(mockAgent.com.atproto.repo.createRecord).toHaveBeenCalledWith(
        expect.objectContaining({
          repo: 'did:plc:test123',
          collection: 'garden.cairn.history',
          record: expect.objectContaining({
            $type: 'garden.cairn.history',
            cairn: 'at://did:plc:old/garden.cairn.definition/old1',
            content: { text: 'Old charm', symbol: '🌿' },
          }),
        })
      )

      expect(mockAgent.com.atproto.repo.putRecord).toHaveBeenCalledWith(
        expect.objectContaining({
          repo: 'did:plc:test123',
          collection: 'garden.cairn.charm',
          rkey: 'self',
          record: expect.objectContaining({
            $type: 'garden.cairn.charm',
            cairn: 'at://did:plc:creator/garden.cairn.definition/new1',
            visit: 'at://did:plc:test123/garden.cairn.visit/v1',
            token: 'at://did:plc:test123/garden.cairn.token/t1',
            content: { text: 'New charm', symbol: '✦' },
          }),
        })
      )
      const putRecordCall = vi.mocked(mockAgent.com.atproto.repo.putRecord).mock.calls[0][0]
      expect(putRecordCall.record).not.toHaveProperty('visibility')
    })

    it('should set down current charm by archiving to history and deleting self', async () => {
      const mockAgent = createMockAgent()
      vi.mocked(mockAgent.com.atproto.repo.getRecord).mockResolvedValue({
        data: {
          cid: 'cid-current',
          value: {
            $type: 'garden.cairn.charm',
            cairn: 'at://did:plc:creator/garden.cairn.definition/cairn1',
            content: { text: 'Steady steps', symbol: '🪨' },
            receivedAt: '2024-05-01T00:00:00Z',
          },
        },
      } as never)
      vi.mocked(mockAgent.com.atproto.repo.createRecord).mockResolvedValue({
        data: { uri: 'at://did:plc:test123/garden.cairn.history/h2', cid: 'cid-h2' },
      } as never)
      vi.mocked(mockAgent.com.atproto.repo.deleteRecord).mockResolvedValue({} as never)

      const agent = new CairnAgent({ agent: mockAgent })
      await agent.setDownCharm()

      expect(mockAgent.com.atproto.repo.createRecord).toHaveBeenCalledWith(
        expect.objectContaining({
          repo: 'did:plc:test123',
          collection: 'garden.cairn.history',
          record: expect.objectContaining({
            $type: 'garden.cairn.history',
            cairn: 'at://did:plc:creator/garden.cairn.definition/cairn1',
            content: { text: 'Steady steps', symbol: '🪨' },
            receivedAt: '2024-05-01T00:00:00Z',
          }),
        })
      )
      expect(mockAgent.com.atproto.repo.deleteRecord).toHaveBeenCalledWith({
        repo: 'did:plc:test123',
        collection: 'garden.cairn.charm',
        rkey: 'self',
      })
    })

    it('should be a no-op when setDownCharm is called with no active charm', async () => {
      const mockAgent = createMockAgent()
      vi.mocked(mockAgent.com.atproto.repo.getRecord).mockRejectedValue(
        new Error('RecordNotFound')
      )

      const agent = new CairnAgent({ agent: mockAgent })
      await agent.setDownCharm()

      expect(mockAgent.com.atproto.repo.createRecord).not.toHaveBeenCalled()
      expect(mockAgent.com.atproto.repo.deleteRecord).not.toHaveBeenCalled()
    })

    it('should list charm history', async () => {
      const mockAgent = createMockAgent()
      vi.mocked(mockAgent.com.atproto.repo.listRecords).mockResolvedValue({
        data: {
          records: [
            {
              uri: 'at://did:plc:test123/garden.cairn.history/h1',
              cid: 'cid-h1',
              value: {
                $type: 'garden.cairn.history',
                cairn: 'at://did:plc:creator/garden.cairn.definition/cairn1',
                content: { text: 'Past charm' },
                receivedAt: '2024-01-01T00:00:00Z',
              },
            },
          ],
          cursor: 'next-cursor',
        },
      } as never)

      const agent = new CairnAgent({ agent: mockAgent })
      const history = await agent.getCharmHistory()

      expect(history.records).toHaveLength(1)
      expect(history.records[0].value.content?.text).toBe('Past charm')
      expect(history.cursor).toBe('next-cursor')
    })
  })

  describe('tokenDisplay', () => {
    it('should put a deterministic tokenDisplay record for shown and hidden', async () => {
      const mockAgent = createMockAgent()
      const cairnUri = 'at://did:plc:test123/garden.cairn.definition/cairn1'
      const tokenUri = 'at://did:plc:visitor/garden.cairn.token/tok1'
      const expectedRkey = tokenUriToRkey(tokenUri)

      vi.mocked(mockAgent.com.atproto.repo.putRecord).mockResolvedValue({
        data: {
          uri: `at://did:plc:test123/garden.cairn.tokenDisplay/${expectedRkey}`,
          cid: 'cid-td1',
        },
      } as never)

      const agent = new CairnAgent({ agent: mockAgent })
      const shown = await agent.setTokenDisplay(cairnUri, tokenUri, 'shown')
      const hidden = await agent.setTokenDisplay(cairnUri, tokenUri, 'hidden')

      expect(shown.value.$type).toBe('garden.cairn.tokenDisplay')
      expect(shown.value.status).toBe('shown')
      expect(hidden.value.status).toBe('hidden')

      expect(mockAgent.com.atproto.repo.putRecord).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          repo: 'did:plc:test123',
          collection: 'garden.cairn.tokenDisplay',
          rkey: expectedRkey,
          record: expect.objectContaining({
            $type: 'garden.cairn.tokenDisplay',
            cairn: cairnUri,
            token: tokenUri,
            status: 'shown',
          }),
        })
      )
      expect(mockAgent.com.atproto.repo.putRecord).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          repo: 'did:plc:test123',
          collection: 'garden.cairn.tokenDisplay',
          rkey: expectedRkey,
          record: expect.objectContaining({
            status: 'hidden',
          }),
        })
      )
    })

    it('should reject setTokenDisplay for a cairn owned by another user', async () => {
      const mockAgent = createMockAgent()
      const agent = new CairnAgent({ agent: mockAgent })

      await expect(
        agent.setTokenDisplay(
          'at://did:plc:someoneelse/garden.cairn.definition/cairn1',
          'at://did:plc:visitor/garden.cairn.token/tok1',
          'shown'
        )
      ).rejects.toThrow('Cannot moderate tokens for a cairn owned by another user')
    })

    it('should paginate listTokenDisplays and optionally filter by cairnUri', async () => {
      const mockAgent = createMockAgent()
      const targetCairn = 'at://did:plc:resolved/garden.cairn.definition/cairn-a'
      const otherCairn = 'at://did:plc:resolved/garden.cairn.definition/cairn-b'

      vi.mocked(mockAgent.com.atproto.repo.listRecords)
        .mockResolvedValueOnce({
          data: {
            records: [
              {
                uri: 'at://did:plc:resolved/garden.cairn.tokenDisplay/r1',
                cid: 'c1',
                value: {
                  $type: 'garden.cairn.tokenDisplay',
                  cairn: targetCairn,
                  token: 'at://did:plc:v1/garden.cairn.token/t1',
                  status: 'shown',
                  updatedAt: '2024-01-01T00:00:00Z',
                },
              },
              {
                uri: 'at://did:plc:resolved/garden.cairn.tokenDisplay/r2',
                cid: 'c2',
                value: {
                  $type: 'garden.cairn.tokenDisplay',
                  cairn: otherCairn,
                  token: 'at://did:plc:v2/garden.cairn.token/t2',
                  status: 'hidden',
                  updatedAt: '2024-01-02T00:00:00Z',
                },
              },
            ],
            cursor: 'td-page-2',
          },
        } as never)
        .mockResolvedValueOnce({
          data: {
            records: [
              {
                uri: 'at://did:plc:resolved/garden.cairn.tokenDisplay/r3',
                cid: 'c3',
                value: {
                  $type: 'garden.cairn.tokenDisplay',
                  cairn: targetCairn,
                  token: 'at://did:plc:v3/garden.cairn.token/t3',
                  status: 'hidden',
                  updatedAt: '2024-01-03T00:00:00Z',
                },
              },
            ],
          },
        } as never)

      const agent = new CairnAgent({ agent: mockAgent })
      const filtered = await agent.listTokenDisplays('@alice.bsky.social', targetCairn)

      expect(filtered).toHaveLength(2)
      expect(filtered.map((r) => r.value.status)).toEqual(['shown', 'hidden'])
      expect(mockAgent.com.atproto.repo.listRecords).toHaveBeenCalledTimes(2)
      expect(mockAgent.com.atproto.repo.listRecords).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          repo: 'did:plc:resolved',
          collection: 'garden.cairn.tokenDisplay',
          cursor: 'td-page-2',
        })
      )
    })
  })
})
