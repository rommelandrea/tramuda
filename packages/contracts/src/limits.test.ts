import { describe, expect, it } from 'vitest'
import {
  assertChunkSizeFits,
  DEFAULT_CHUNK_SIZE_BYTES,
  DEFAULT_MAX_REQUEST_BODY_BYTES,
  MiB,
} from './limits.ts'

describe('assertChunkSizeFits', () => {
  it('accepts the defaults', () => {
    expect(() =>
      assertChunkSizeFits(DEFAULT_CHUNK_SIZE_BYTES, DEFAULT_MAX_REQUEST_BODY_BYTES),
    ).not.toThrow()
  })

  it('rejects a chunk that leaves no margin under the body limit', () => {
    expect(() => assertChunkSizeFits(2 * MiB, 2 * MiB)).toThrow(RangeError)
  })

  it.each([0, -1, 1.5, Number.NaN])('rejects the invalid chunk size %s', (size) => {
    expect(() => assertChunkSizeFits(size, DEFAULT_MAX_REQUEST_BODY_BYTES)).toThrow(RangeError)
  })
})
