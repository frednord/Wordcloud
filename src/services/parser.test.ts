import { describe, expect, it } from 'vitest'
import { describeLineCount, parseInput, splitEntries } from './parser'

describe('splitEntries', () => {
  it('keeps each line as one entry, including whole sentences', () => {
    expect(splitEntries('Du är en snäll vän\nBra på att pyssla\n\nGlad')).toEqual([
      'Du är en snäll vän',
      'Bra på att pyssla',
      'Glad',
    ])
  })

  it('splits a single line on commas', () => {
    expect(splitEntries('glad, snäll ,rolig')).toEqual(['glad', 'snäll', 'rolig'])
  })

  it('keeps commas inside a sentence when there are several lines', () => {
    expect(splitEntries('Snäll, rolig och glad\nLugn')).toEqual(['Snäll, rolig och glad', 'Lugn'])
  })

  it('splits on semicolons and handles Windows line endings', () => {
    expect(splitEntries('a;b\r\nc')).toEqual(['a', 'b', 'c'])
  })

  it('trims bullets, quotes, extra spaces and trailing full stops', () => {
    expect(splitEntries('- Hjälpsam.\n•  "Bra   på  att simma"\n* Lugn')).toEqual([
      'Hjälpsam',
      'Bra på att simma',
      'Lugn',
    ])
  })

  it('returns nothing for blank input', () => {
    expect(splitEntries('  \n \n')).toEqual([])
  })
})

describe('parseInput', () => {
  it('counts repeats case-insensitively and keeps the first spelling', () => {
    expect(parseInput('Glad\nrolig\nGLAD\nglad')).toEqual([
      { text: 'Glad', count: 3 },
      { text: 'rolig', count: 1 },
    ])
  })

  it('treats å, ä and ö as their own letters', () => {
    const result = parseInput('År\nar\nÖl\nol\nÄNG\näng')
    expect(result).toEqual([
      { text: 'ÄNG', count: 2 },
      { text: 'År', count: 1 },
      { text: 'ar', count: 1 },
      { text: 'Öl', count: 1 },
      { text: 'ol', count: 1 },
    ])
  })

  it('keeps input order for equal counts', () => {
    expect(parseInput('c\nb\na').map((e) => e.text)).toEqual(['c', 'b', 'a'])
  })

  it('handles thousands of lines quickly', () => {
    const lines = Array.from({ length: 5000 }, (_, i) => `Ord nummer ${i % 1200}`).join('\n')
    const start = performance.now()
    const result = parseInput(lines)
    expect(performance.now() - start).toBeLessThan(200)
    expect(result).toHaveLength(1200)
    expect(result[0].count).toBe(5)
  })
})

describe('describeLineCount', () => {
  it('uses singular for one unique line and one line in total', () => {
    expect(describeLineCount(parseInput('Glad'))).toBe('1 unik rad av totalt 1 rad')
  })

  it('uses singular for one unique line among several', () => {
    expect(describeLineCount(parseInput('Glad\nglad'))).toBe('1 unik rad av totalt 2 rader')
  })

  it('uses plural for several unique lines', () => {
    expect(describeLineCount(parseInput('Glad\nRolig\nglad\nSnäll\nRolig'))).toBe('3 unika rader av totalt 5 rader')
  })
})
