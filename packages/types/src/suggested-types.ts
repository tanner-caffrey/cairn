/**
 * Suggested cairn types with predefined content schemas and configurations.
 *
 * These are not enforced - creators can define custom types and schemas.
 * They provide sensible defaults for common use cases.
 */

export const CAIRN_TYPES = {
  prayer: 'prayer',
  memorial: 'memorial',
  offering: 'offering',
  witness: 'witness',
} as const

export type CairnType = (typeof CAIRN_TYPES)[keyof typeof CAIRN_TYPES]

/**
 * Prayer cairn: A place for spiritual intentions.
 * Anonymous by default, simple text-only interaction.
 */
export const prayerSchema = {
  $type: 'garden.cairn.contentSchema#prayer',
  $version: 1,
  fields: {
    intention: {
      type: 'string',
      maxLength: 1000,
      required: false,
      placeholder: 'Your intention (optional)',
    },
  },
} as const

export const prayerDefaults = {
  type: CAIRN_TYPES.prayer,
  blessing: {
    enabled: true,
    symbol: '🙏',
  },
  visitorTracking: {
    enabled: true,
    preset: 'anonymous' as const,
    fields: ['timestamp' as const],
    visibility: 'private' as const,
  },
  showVisitorCount: true,
}

/**
 * Memorial cairn: A place to honor and remember.
 * Guestbook-style with optional name and message.
 */
export const memorialSchema = {
  $type: 'garden.cairn.contentSchema#memorial',
  $version: 1,
  fields: {
    name: {
      type: 'string',
      maxLength: 100,
      required: false,
      placeholder: 'Your name (optional)',
    },
    message: {
      type: 'string',
      maxLength: 2000,
      required: false,
      placeholder: 'Share a memory or message',
    },
    relationship: {
      type: 'string',
      maxLength: 100,
      required: false,
      placeholder: 'How you knew them',
    },
  },
} as const

export const memorialDefaults = {
  type: CAIRN_TYPES.memorial,
  blessing: {
    enabled: true,
    symbol: '🕯️',
  },
  visitorTracking: {
    enabled: true,
    preset: 'guestbook' as const,
    fields: ['timestamp' as const, 'identity' as const, 'preview' as const],
    visibility: 'public' as const,
  },
  showVisitorCount: true,
}

/**
 * Offering cairn: A place to leave symbolic gifts.
 * Tracks what visitors offer, public or private.
 */
export const offeringSchema = {
  $type: 'garden.cairn.contentSchema#offering',
  $version: 1,
  fields: {
    offering: {
      type: 'string',
      maxLength: 500,
      required: true,
      placeholder: 'What do you offer?',
    },
    note: {
      type: 'string',
      maxLength: 1000,
      required: false,
      placeholder: 'A note with your offering',
    },
  },
} as const

export const offeringDefaults = {
  type: CAIRN_TYPES.offering,
  blessing: {
    enabled: true,
    symbol: '🌿',
  },
  visitorTracking: {
    enabled: true,
    preset: 'guestbook' as const,
    fields: ['timestamp' as const, 'preview' as const],
    visibility: 'creator-only' as const,
  },
  showVisitorCount: true,
}

/**
 * Witness cairn: A place to acknowledge a truth or event.
 * Full tracking, public visibility.
 */
export const witnessSchema = {
  $type: 'garden.cairn.contentSchema#witness',
  $version: 1,
  fields: {
    statement: {
      type: 'string',
      maxLength: 2000,
      required: false,
      placeholder: 'I witness...',
    },
  },
} as const

export const witnessDefaults = {
  type: CAIRN_TYPES.witness,
  blessing: {
    enabled: true,
    symbol: '👁️',
  },
  visitorTracking: {
    enabled: true,
    preset: 'full' as const,
    fields: [
      'timestamp' as const,
      'identity' as const,
      'preview' as const,
      'content' as const,
    ],
    visibility: 'public' as const,
  },
  showVisitorCount: true,
}

/**
 * All suggested schemas indexed by type
 */
export const suggestedSchemas = {
  [CAIRN_TYPES.prayer]: prayerSchema,
  [CAIRN_TYPES.memorial]: memorialSchema,
  [CAIRN_TYPES.offering]: offeringSchema,
  [CAIRN_TYPES.witness]: witnessSchema,
} as const

/**
 * All suggested defaults indexed by type
 */
export const suggestedDefaults = {
  [CAIRN_TYPES.prayer]: prayerDefaults,
  [CAIRN_TYPES.memorial]: memorialDefaults,
  [CAIRN_TYPES.offering]: offeringDefaults,
  [CAIRN_TYPES.witness]: witnessDefaults,
} as const
