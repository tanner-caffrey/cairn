import { describe, it, expect } from 'vitest'
import { createMemoryStore } from './node'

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
