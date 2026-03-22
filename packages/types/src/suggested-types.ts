/**
 * Suggested tags and default configurations for common cairn use cases.
 *
 * These are not enforced — creators can use any tags and any configuration.
 * They provide sensible starting points.
 */

/**
 * Commonly suggested tags for cairns
 */
export const SUGGESTED_TAGS = [
  'memorial',
  'landmark',
  'contemplative',
  'personal',
  'silly',
  'sacred',
] as const

export type SuggestedTag = (typeof SUGGESTED_TAGS)[number]

/**
 * Token symbols that can be used as defaults
 */
export const TOKEN_SYMBOLS = {
  stone: 'stone',
  flower: 'flower',
  candle: 'candle',
  leaf: 'leaf',
} as const

export type TokenSymbol = (typeof TOKEN_SYMBOLS)[keyof typeof TOKEN_SYMBOLS]

/**
 * Default blessing configuration
 */
export const DEFAULT_BLESSING_CONFIG = {
  enabled: false,
  trigger: 'on-visit' as const,
} as const

/**
 * Default token configuration
 */
export const DEFAULT_TOKEN_CONFIG = {
  defaultSymbol: 'stone' as const,
  allowText: true,
  allowImage: true,
  allowLink: true,
  visitorChoosesSymbol: false,
} as const

/**
 * Default moderation configuration
 */
export const DEFAULT_MODERATION_CONFIG = {
  mode: 'review' as const,
} as const
