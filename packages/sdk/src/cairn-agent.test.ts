import { describe, it, expect, vi, beforeEach } from 'vitest'
import { CairnAgent } from './cairn-agent'
import type { AtpAgent } from '@atproto/api'

function createMockAgent(overrides: Partial<AtpAgent> = {}): AtpAgent {
  return {
    session: { did: 'did:plc:test123' },
    resolveHandle: vi.fn().mockResolvedValue({ data: { did: 'did:plc:resolved' } }),
    com: {
      atproto: {
        repo: {
          getRecord: vi.fn(),
          listRecords: vi.fn(),
          createRecord: vi.fn(),
          putRecord: vi.fn(),
          deleteRecord: vi.fn(),
        },
      },
    },
    ...overrides,
  } as unknown as AtpAgent
}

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
    it('should find cairn by name', async () => {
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

    it('should return null when cairn not found', async () => {
      const mockAgent = createMockAgent()
      vi.mocked(mockAgent.com.atproto.repo.listRecords).mockResolvedValue({
        data: { records: [] },
      } as never)

      const agent = new CairnAgent({ agent: mockAgent })
      const result = await agent.getCairn('@alice.bsky.social', 'nonexistent')

      expect(result).toBeNull()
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

    it('should create a cairn with tags and token config', async () => {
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
        },
      })

      expect(result.value.tags).toEqual(['memorial', 'sacred'])
      expect(result.value.tokenConfig?.defaultSymbol).toBe('candle')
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

  describe('getBlessing', () => {
    it('should return current blessing', async () => {
      const mockAgent = createMockAgent()
      vi.mocked(mockAgent.com.atproto.repo.getRecord).mockResolvedValue({
        data: {
          cid: 'cid123',
          value: {
            $type: 'garden.cairn.blessing',
            cairn: 'at://did:plc:creator/garden.cairn.definition/cairn123',
            content: { text: 'Peace be with you', symbol: '🕯️' },
            receivedAt: '2024-01-01T00:00:00Z',
          },
        },
      } as never)

      const agent = new CairnAgent({ agent: mockAgent })
      const result = await agent.getBlessing()

      expect(result).not.toBeNull()
      expect(result?.value.content?.text).toBe('Peace be with you')
    })

    it('should return null when no blessing', async () => {
      const mockAgent = createMockAgent()
      vi.mocked(mockAgent.com.atproto.repo.getRecord).mockRejectedValue(
        new Error('RecordNotFound')
      )

      const agent = new CairnAgent({ agent: mockAgent })
      const result = await agent.getBlessing()

      expect(result).toBeNull()
    })
  })
})
