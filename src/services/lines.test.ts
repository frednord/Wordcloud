import { describe, expect, it } from 'vitest'
import { insertLineAt, removeLineAt } from './lines'

describe('removeLineAt', () => {
  it('removes only the chosen line', () => {
    expect(removeLineAt('Glad\nSnäll\nRolig', 1)).toBe('Glad\nRolig')
    expect(removeLineAt('Glad\nSnäll\nRolig', 0)).toBe('Snäll\nRolig')
    expect(removeLineAt('Glad\nSnäll\nRolig', 2)).toBe('Glad\nSnäll')
  })

  it('removes one copy of a repeated line, not all of them', () => {
    expect(removeLineAt('Glad\nSnäll\nGlad', 2)).toBe('Glad\nSnäll')
  })

  it('leaves the text alone for a line that does not exist', () => {
    expect(removeLineAt('Glad', 3)).toBe('Glad')
    expect(removeLineAt('Glad', -1)).toBe('Glad')
  })

  it('empties the text when the only line goes', () => {
    expect(removeLineAt('Glad', 0)).toBe('')
  })
})

describe('insertLineAt', () => {
  it('puts a removed line back where it was', () => {
    const text = 'Glad\nSnäll\nRolig'
    expect(insertLineAt(removeLineAt(text, 1), 1, 'Snäll')).toBe(text)
    expect(insertLineAt(removeLineAt(text, 0), 0, 'Glad')).toBe(text)
    expect(insertLineAt(removeLineAt(text, 2), 2, 'Rolig')).toBe(text)
  })

  it('adds the line last when the text has become shorter', () => {
    expect(insertLineAt('Glad', 5, 'Rolig')).toBe('Glad\nRolig')
  })

  it('keeps an empty last line last', () => {
    expect(insertLineAt('Glad\n', 1, 'Rolig')).toBe('Glad\nRolig\n')
  })

  it('handles empty text', () => {
    expect(insertLineAt('', 2, 'Glad')).toBe('Glad')
  })
})
