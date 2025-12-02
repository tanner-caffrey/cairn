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
 *   // Use suggested cairn types
 *   import { suggestedDefaults, CAIRN_TYPES } from '@cairn-garden/types'
 *   const defaults = suggestedDefaults[CAIRN_TYPES.memorial]
 */

export * from './lexicons/garden.js'
export * from './suggested-types.js'
