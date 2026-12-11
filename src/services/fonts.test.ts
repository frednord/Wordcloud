import { describe, expect, it } from 'vitest'
import { DEFAULT_FONTS, FONTS, FONT_IDS, cssFamily, fontPicker, normalizeFonts, widestFont } from './fonts'

describe('font list', () => {
  it('has ten fonts, the default ones first', () => {
    expect(FONTS).toHaveLength(10)
    expect(FONTS.map((f) => f.id)).toEqual([...FONT_IDS])
    expect(DEFAULT_FONTS).toEqual(['quicksand', 'pacifico'])
  })

  it('names a fallback family for each kind', () => {
    expect(cssFamily('pacifico')).toBe('"Pacifico", cursive')
    expect(cssFamily('playfair-display')).toBe('"Playfair Display", serif')
    expect(cssFamily('open-sans')).toBe('"Open Sans", sans-serif')
  })
})

describe('normalizeFonts', () => {
  it('drops unknown fonts and repeats and keeps list order', () => {
    expect(normalizeFonts(['caveat', 'nope', 'quicksand', 'caveat'])).toEqual(['quicksand', 'caveat'])
  })

  it('falls back to the default when nothing is chosen', () => {
    expect(normalizeFonts([])).toEqual(['quicksand', 'pacifico'])
    expect(normalizeFonts(undefined)).toEqual(['quicksand', 'pacifico'])
  })
})

describe('fontPicker', () => {
  it('gives every sixth item a script font when scripts are mixed with others', () => {
    const pick = fontPicker(['quicksand', 'oswald', 'pacifico', 'caveat'])
    const picked = Array.from({ length: 24 }, (_, n) => pick(n))
    picked.forEach((id, n) => expect(['pacifico', 'caveat'].includes(id)).toBe(n % 6 === 3))
    expect(new Set(picked)).toEqual(new Set(['quicksand', 'oswald', 'pacifico', 'caveat']))
  })

  it('takes turns when all fonts are of one kind', () => {
    const pick = fontPicker(['courgette', 'pacifico'])
    expect([0, 1, 2, 3].map(pick)).toEqual(['pacifico', 'courgette', 'pacifico', 'courgette'])
  })
})

describe('widestFont', () => {
  it('sizes for the widest chosen font', () => {
    expect(widestFont(['oswald', 'montserrat'])).toBe(1.15)
    expect(widestFont(['caveat'])).toBe(0.78)
  })
})
