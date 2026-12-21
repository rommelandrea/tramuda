import { describe, expect, it } from 'vitest'
import { commandSubject, eventSubject } from './subjects.ts'

describe('subjects', () => {
  it('builds versioned command subjects', () => {
    expect(commandSubject('transfer', 'create')).toBe('tramuda.transfer.create.v1')
    expect(commandSubject('upload', 'chunk_status', 2)).toBe('tramuda.upload.chunk_status.v2')
  })

  it('builds versioned event subjects', () => {
    expect(eventSubject('file', 'assembled')).toBe('tramuda.evt.file.assembled.v1')
  })

  it.each([
    ['Transfer', 'create'],
    ['transfer', 'create.all'],
    ['transfer', '*'],
    ['transfer', '>'],
    ['', 'create'],
  ])('rejects unsafe tokens %s / %s', (service, action) => {
    expect(() => commandSubject(service, action)).toThrow(TypeError)
  })

  it('rejects invalid major versions', () => {
    expect(() => eventSubject('file', 'assembled', 0)).toThrow(TypeError)
  })
})
