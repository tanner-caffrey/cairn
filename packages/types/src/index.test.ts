import { describe, it, expect } from 'vitest'
import {
  garden,
  cairn,
  DEFAULT_CHARM_CONFIG,
  DEFAULT_TOKEN_CONFIG,
  DEFAULT_MODERATION_CONFIG,
  SUGGESTED_TAGS,
  TOKEN_SYMBOLS,
} from './index.js'

describe('@cairn-garden/types', () => {
  it('exports default configurations matching spec', () => {
    expect(DEFAULT_CHARM_CONFIG).toEqual({
      enabled: false,
      trigger: 'on-visit',
    })
    expect(DEFAULT_TOKEN_CONFIG).toEqual({
      defaultSymbol: 'stone',
      allowText: true,
      allowImage: false,
      allowLink: false,
      visitorChoosesSymbol: true,
    })
    expect(DEFAULT_MODERATION_CONFIG).toEqual({
      mode: 'review',
    })
    expect(SUGGESTED_TAGS).toContain('memorial')
    expect(TOKEN_SYMBOLS).toEqual({
      stone: 'stone',
      flower: 'flower',
      candle: 'candle',
      leaf: 'leaf',
    })
  })

  it('exports garden.cairn and cairn namespaces consistently', () => {
    expect(garden.cairn.definition.$nsid).toBe('garden.cairn.definition')
    expect(garden.cairn.charm.$nsid).toBe('garden.cairn.charm')
    expect(garden.cairn.history.$nsid).toBe('garden.cairn.history')
    expect(garden.cairn.tokenDisplay.$nsid).toBe('garden.cairn.tokenDisplay')
    expect(cairn.charm.$nsid).toBe('garden.cairn.charm')
  })

  it('validates garden.cairn.definition with charmConfig and hearth theme', () => {
    const record = garden.cairn.definition.$build({
      name: 'ridge-overlook',
      title: 'Ridge Overlook',
      visibility: 'public',
      moderation: { mode: 'review' },
      tokenConfig: {
        defaultSymbol: 'stone',
        allowText: true,
        allowImage: false,
        allowLink: false,
        visitorChoosesSymbol: true,
      },
      charmConfig: {
        enabled: true,
        trigger: 'on-either',
        text: 'Walk gently',
        symbol: '🌿',
      },
      theme: {
        preset: 'hearth',
        fontFamily: 'serif',
      },
      createdAt: '2026-12-14T00:00:00.000Z',
    })

    const result = garden.cairn.definition.$safeValidate(record)
    expect(result.success).toBe(true)
  })

  it('validates garden.cairn.charm and garden.cairn.history records', () => {
    const charmRecord = garden.cairn.charm.$build({
      cairn: 'at://did:plc:creator123/garden.cairn.definition/3k2a',
      visit: 'at://did:plc:visitor123/garden.cairn.visit/3k2b',
      content: { text: 'Warmth by the hearth', symbol: '🕯️' },
      receivedAt: '2026-12-14T00:00:00.000Z',
    })
    expect(garden.cairn.charm.$safeValidate(charmRecord).success).toBe(true)

    const historyRecord = garden.cairn.history.$build({
      cairn: 'at://did:plc:creator123/garden.cairn.definition/3k2a',
      content: { text: 'Warmth by the hearth', symbol: '🕯️' },
      receivedAt: '2026-12-14T00:00:00.000Z',
    })
    expect(garden.cairn.history.$safeValidate(historyRecord).success).toBe(true)
  })

  it('validates garden.cairn.definition with Spaces fields and garden.cairn.visit with reflection', () => {
    const privateCairn = garden.cairn.definition.$build({
      name: 'family-hearth',
      title: 'Family Hearth',
      visibility: 'private',
      allowPrivateTokens: true,
      spaceUri: 'at:space/did:plc:creator123/garden.cairn.space/3k2a',
      privateTokensSpaceUri: 'at:space/did:plc:creator123/garden.cairn.privateTokens/3k2b',
      createdAt: '2026-12-14T00:00:00.000Z',
    })
    expect(garden.cairn.definition.$safeValidate(privateCairn).success).toBe(true)

    const privateVisit = garden.cairn.visit.$build({
      cairn: 'at://did:plc:creator123/garden.cairn.definition/3k2a',
      reflection: 'Sat quietly by the moss for ten minutes.',
      createdAt: '2026-12-14T00:00:00.000Z',
    })
    expect(garden.cairn.visit.$safeValidate(privateVisit).success).toBe(true)
  })

  it('validates garden.cairn.tokenDisplay records', () => {
    const displayRecord = garden.cairn.tokenDisplay.$build({
      cairn: 'at://did:plc:creator123/garden.cairn.definition/3k2a',
      token: 'at://did:plc:visitor123/garden.cairn.token/3k2c',
      status: 'shown',
      updatedAt: '2026-12-14T00:00:00.000Z',
    })
    expect(garden.cairn.tokenDisplay.$safeValidate(displayRecord).success).toBe(true)

    const invalid = garden.cairn.tokenDisplay.$safeValidate({
      $type: 'garden.cairn.tokenDisplay',
      cairn: 'not-an-at-uri',
      token: 'at://did:plc:visitor123/garden.cairn.token/3k2c',
      status: 'shown',
      updatedAt: '2026-12-14T00:00:00.000Z',
    })
    expect(invalid.success).toBe(false)
  })
})
