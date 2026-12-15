/**
 * @cairn-garden/types
 *
 * TypeScript types, lexicons, and validation for Cairn
 *
 * Usage:
 *   import { garden } from '@cairn-garden/types'
 *
 *   // Access types
 *   const cairn: garden.cairn.definition.Main = { ... }
 *
 *   // Validate records
 *   const result = garden.cairn.definition.$validate(data)
 *
 *   // Build records with type inference
 *   const record = garden.cairn.definition.$build({ ... })
 *
 *   // Use suggested tags and defaults
 *   import { SUGGESTED_TAGS, DEFAULT_TOKEN_CONFIG } from '@cairn-garden/types'
 */

export * from './lexicons/index.js'
export * from './lexicons/garden.js'
export * from './suggested-types.js'
