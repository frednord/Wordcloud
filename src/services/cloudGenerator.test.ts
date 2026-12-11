import { describe, expect, it } from 'vitest'
import {
  CLOUD_SIZE,
  MAX_ITEMS,
  PALETTE,
  estimateArea,
  ovalArea,
  FEWEST_ITEMS,
  buildCloudItems,
  drawPlacements,
  fillOval,
  itemsForLevel,
  insideOval,
  layoutSteps,
  splitInTwo,
  widestLine,
  fontWeightFor,
  fontFor,
  fontsInPlacements,
  visibleIndices,
  type Placement,
  maxFontSizeFor,
  minFontSize,
  paintOval,
  LEGACY_CLOUD_SIZE,
  ROTATION,
  layoutSize,
  pickRotation,
} from './cloudGenerator'

describe('buildCloudItems', () => {
  it('returns nothing for no entries', () => {
    expect(buildCloudItems([])).toEqual([])
  })

  it('repeats a short list so the shape fills up', () => {
    const items = buildCloudItems([
      { text: 'Glad', count: 1 },
      { text: 'Snäll', count: 1 },
    ])
    expect(items.length).toBeGreaterThanOrEqual(60)
    expect(items.filter((i) => i.text === 'Glad')).toHaveLength(items.length / 2)
  })

  it('sorts items largest first', () => {
    const items = buildCloudItems([
      { text: 'Glad', count: 3 },
      { text: 'Snäll', count: 1 },
      { text: 'Bra på att simma', count: 2 },
    ])
    const sizes = items.map((i) => i.size)
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a))
  })

  it('makes more frequent entries start larger', () => {
    const items = buildCloudItems([
      { text: 'Rolig', count: 4 },
      { text: 'Lugn!', count: 1 },
    ])
    const largest = (text: string) => Math.max(...items.filter((i) => i.text === text).map((i) => i.size))
    expect(largest('Rolig')).toBeGreaterThan(largest('Lugn!'))
  })

  it('keeps long sentences narrow enough to fit across the oval', () => {
    const sentence = 'Du är en väldigt snäll och omtänksam vän'
    const items = buildCloudItems([{ text: sentence, count: 1 }])
    for (const item of items) expect(item.size).toBeLessThanOrEqual(maxFontSizeFor(widestLine(item), CLOUD_SIZE))
  })

  it('keeps every sentence on one line when splitting is turned off', () => {
    const sentence = 'Du är en väldigt snäll och omtänksam vän'
    const items = buildCloudItems([{ text: sentence, count: 1 }], CLOUD_SIZE, { splitLines: false })
    expect(items.every((i) => !i.lines)).toBe(true)
  })

  it('splits the largest copies of a long sentence over two lines so it can be larger', () => {
    const sentence = 'Du är en väldigt snäll och omtänksam vän'
    const items = buildCloudItems([
      { text: sentence, count: 1 },
      { text: 'Mod', count: 1 },
    ])
    const copies = items.filter((i) => i.text === sentence)
    const split = copies.filter((i) => i.lines)
    expect(split.length).toBeGreaterThan(0)
    expect(split[0].lines).toEqual(['Du är en väldigt snäll', 'och omtänksam vän'])
    expect(Math.max(...split.map((i) => i.size))).toBeGreaterThan(maxFontSizeFor(sentence, CLOUD_SIZE))
    // The small filler copies stay on one line.
    expect(copies.some((i) => !i.lines)).toBe(true)
    expect(items.filter((i) => i.text === 'Mod').every((i) => !i.lines)).toBe(true)
  })

  it('never goes below the minimum size', () => {
    const items = buildCloudItems([{ text: 'a', count: 1 }])
    expect(Math.min(...items.map((i) => i.size))).toBeGreaterThanOrEqual(minFontSize(CLOUD_SIZE))
  })

  it('uses only reference colours and mixes in some emphasised words', () => {
    const items = buildCloudItems([{ text: 'Glad', count: 1 }])
    const textColours: string[] = [PALETTE.yellow, PALETTE.coral, PALETTE.navy, PALETTE.sky]
    expect(items.every((i) => textColours.includes(i.color))).toBe(true)
    expect(new Set(items.map((i) => i.color)).size).toBe(4)
    expect(items.some((i) => i.style === 'emphasis')).toBe(true)
    expect(items.some((i) => i.style === 'regular')).toBe(true)
  })

  it('caps the list for very long input', () => {
    const entries = Array.from({ length: 1000 }, (_, i) => ({ text: `ord ${i}`, count: 1 }))
    const items = buildCloudItems(entries)
    expect(items.length).toBeLessThanOrEqual(MAX_ITEMS)
    expect(items.map((i) => i.text)).toContain('ord 0')
  })

  it('shrinks long lists so they fit in the oval', () => {
    const entries = Array.from({ length: 300 }, (_, i) => ({ text: `Bra på sak nummer ${i}`, count: 1 }))
    const items = buildCloudItems(entries)
    expect(estimateArea(items)).toBeLessThanOrEqual(3.05 * ovalArea(CLOUD_SIZE))
  })
})

describe('fontWeightFor', () => {
  it('uses the weight of the chosen font', () => {
    expect(fontWeightFor({ style: 'regular', font: 'quicksand' })).toBe('500')
    expect(fontWeightFor({ style: 'emphasis', font: 'pacifico' })).toBe('400')
  })

  it('keeps the old Fredoka styles for items saved without a font', () => {
    expect(fontWeightFor({ style: 'regular' })).toBe('500')
    expect(fontWeightFor({ style: 'emphasis' })).toBe('italic 700')
  })
})

describe('fonts in the cloud', () => {
  it('uses the default fonts, with about one in six items in script', () => {
    const items = buildCloudItems([{ text: 'Glad', count: 1 }])
    expect(new Set(items.map((i) => i.font))).toEqual(new Set(['quicksand', 'pacifico']))
    const script = items.filter((i) => i.font === 'pacifico').length
    expect(script / items.length).toBeGreaterThan(0.1)
    expect(script / items.length).toBeLessThan(0.25)
    expect(items.every((i) => (i.font === 'pacifico') === (i.style === 'emphasis'))).toBe(true)
  })

  it('uses only the chosen fonts', () => {
    const items = buildCloudItems([{ text: 'Glad', count: 1 }], CLOUD_SIZE, { fonts: ['oswald', 'caveat', 'nunito'] })
    expect(new Set(items.map((i) => i.font))).toEqual(new Set(['oswald', 'caveat', 'nunito']))
  })

  it('draws each item in its own font', () => {
    const [item] = buildCloudItems([{ text: 'Glad', count: 1 }], CLOUD_SIZE, { fonts: ['playfair-display'] })
    expect(fontFor(item)).toBe(`700 ${item.size}px "Playfair Display", serif`)
  })

  it('finds the fonts of a saved cloud from its placements', () => {
    // Browsers may give the family back with or without quotes.
    const fonts = fontsInPlacements([
      { font: '400 90px "Pacifico", cursive' },
      { font: '500 20px Quicksand, sans-serif' },
    ])
    expect(fonts.sort()).toEqual(['pacifico', 'quicksand'])
  })
})

describe('paintOval', () => {
  it('fills the page white and draws a grey ellipse', () => {
    const calls: string[] = []
    const ctx = {
      set fillStyle(value: string) {
        calls.push(`fill ${value}`)
      },
      fillRect: () => calls.push('rect'),
      beginPath: () => calls.push('begin'),
      ellipse: (_x: number, _y: number, rx: number, ry: number) => calls.push(`ellipse ${rx}x${ry}`),
      fill: () => calls.push('fill'),
    } as unknown as CanvasRenderingContext2D
    paintOval(ctx, 100, 200)
    expect(calls).toEqual(['fill #ffffff', 'rect', `fill ${PALETTE.background}`, 'begin', 'ellipse 48x98', 'fill'])
  })
})

describe('visibleIndices', () => {
  const entries = [
    { text: 'Mod', count: 1 },
    { text: 'Du är en väldigt snäll och omtänksam vän', count: 1 },
    { text: 'Glad', count: 1 },
  ]

  it('shows everything at the far left', () => {
    const items = buildCloudItems(entries)
    expect(visibleIndices(items, 0).size).toBe(items.length)
  })

  it('shows each entry once at the far right, long sentences included', () => {
    const items = buildCloudItems(entries)
    const shown = [...visibleIndices(items, 1)].map((i) => items[i].text)
    expect(shown.sort()).toEqual(entries.map((e) => e.text).sort())
  })

  it('hides the smaller copies first and fewer items the further right', () => {
    const items = buildCloudItems(entries)
    let previous = items.length
    for (const level of [0.25, 0.5, 0.75, 1]) {
      const shown = visibleIndices(items, level)
      expect(shown.size).toBeLessThanOrEqual(previous)
      previous = shown.size
      const hidden = items.filter((_, i) => !shown.has(i))
      const lowestShown = Math.min(...[...shown].map((i) => items[i].importance))
      expect(hidden.every((item) => item.importance <= lowestShown)).toBe(true)
    }
  })

  it('keeps only the most frequent entries when there are many', () => {
    const many = Array.from({ length: 50 }, (_, i) => ({ text: `ord ${i}`, count: i < 3 ? 5 : 1 }))
    const items = buildCloudItems(many)
    const shown = [...visibleIndices(items, 1)].map((i) => items[i].text)
    expect(shown).toHaveLength(FEWEST_ITEMS)
    expect(shown).toEqual(expect.arrayContaining(['ord 0', 'ord 1', 'ord 2']))
  })

  it('picks among placed items only, so an entry whose largest copy did not fit still shows', () => {
    const items = buildCloudItems(entries)
    const firstMod = items.findIndex((i) => i.text === 'Mod')
    const placed = new Set(items.map((_, i) => i).filter((i) => i !== firstMod))
    const shown = [...visibleIndices(items, 1, placed)]
    expect(shown).not.toContain(firstMod)
    expect(shown.map((i) => items[i].text)).toContain('Mod')
  })

  it('handles an empty list', () => {
    expect(visibleIndices([], 0.5).size).toBe(0)
  })
})

describe('fillOval', () => {
  it('enlarges a reduced list without making anything wider than the oval', () => {
    const items = buildCloudItems([
      { text: 'Mod', count: 1 },
      { text: 'Du är en väldigt snäll och omtänksam vän', count: 1 },
    ])
    const shown = visibleIndices(items, 1)
    const kept = items.filter((_, i) => shown.has(i))
    const filled = fillOval(kept)
    expect(estimateArea(filled)).toBeGreaterThan(estimateArea(kept))
    for (const item of filled) expect(item.size).toBeLessThanOrEqual(maxFontSizeFor(widestLine(item), CLOUD_SIZE))
  })

  it('leaves a cloud that already fills the oval unchanged', () => {
    const entries = Array.from({ length: 300 }, (_, i) => ({ text: `Bra på sak nummer ${i}`, count: 1 }))
    const items = buildCloudItems(entries)
    expect(fillOval(items).map((i) => i.size)).toEqual(items.map((i) => i.size))
  })

  it('changes nothing at the far left of the slider', () => {
    const items = buildCloudItems([{ text: 'Glad', count: 1 }])
    expect(itemsForLevel(items, 0)).toEqual(items)
    expect(itemsForLevel(items, 1)).toHaveLength(1)
  })
})

describe('drawPlacements', () => {
  it('repaints the oval and redraws only the visible items where they were', () => {
    const drawn: string[] = []
    const ctx = {
      save: () => {},
      restore: () => {},
      setTransform: () => {},
      fillRect: () => {},
      beginPath: () => {},
      ellipse: () => {},
      fill: () => {},
      fillText: (text: string, x: number, y: number) => drawn.push(`${text}@${x},${y}`),
    } as unknown as CanvasRenderingContext2D
    const at = (index: number, text: string): Placement => ({
      index,
      text,
      transform: [1, 0, 0, 1, 0, 0],
      font: '500 40px sans-serif',
      color: PALETTE.navy,
      x: index,
      y: index * 2,
    })
    drawPlacements(ctx, 100, 200, [at(0, 'Mod'), at(1, 'Glad'), at(2, 'Lugn')], new Set([0, 2]))
    expect(drawn).toEqual(['Mod@0,0', 'Lugn@2,4'])
  })
})

describe('splitInTwo', () => {
  it('splits at the space that gives the most even lines', () => {
    expect(splitInTwo('Du är en väldigt snäll och omtänksam vän')).toEqual([
      'Du är en väldigt snäll',
      'och omtänksam vän',
    ])
  })

  it('leaves short text and text without spaces alone', () => {
    expect(splitInTwo('Bra på att pyssla')).toBeNull()
    expect(splitInTwo('Supercalifragilisticexpialidocious')).toBeNull()
  })
})

describe('layoutSteps', () => {
  it('places the largest block of each sentence first, then keeps size order', () => {
    const item = (text: string, lines?: [string, string]) => ({
      text,
      size: 10,
      color: PALETTE.navy,
      style: 'regular' as const,
      importance: 1,
      entry: 0,
      ...(lines ? { lines } : {}),
    })
    const steps = layoutSteps([
      item('Mod'),
      item('Glad'),
      item('a b', ['a', 'b']),
      item('Lugn'),
      item('a b', ['a', 'b']),
    ])
    expect(steps).toEqual([
      { kind: 'block', index: 2, early: true },
      { kind: 'words', indices: [0, 1, 3] },
      { kind: 'block', index: 4, early: false },
    ])
  })
})

describe('insideOval', () => {
  it('accepts a box in the middle and rejects one in a corner', () => {
    expect(insideOval({ x: 40, y: 80, width: 20, height: 40 }, 100, 200)).toBe(true)
    expect(insideOval({ x: 0, y: 0, width: 20, height: 20 }, 100, 200)).toBe(false)
  })
})

describe('lying oval and tilted words', () => {
  it('draws the oval wider than high, 4 : 3 like the references turned upright', () => {
    expect(CLOUD_SIZE.width / CLOUD_SIZE.height).toBeCloseTo(4 / 3, 1)
  })

  it('reads older layouts without a size as the standing oval', () => {
    expect(layoutSize({})).toEqual(LEGACY_CLOUD_SIZE)
    expect(layoutSize({ size: CLOUD_SIZE })).toEqual(CLOUD_SIZE)
  })

  it('turns about as many words, and by about as much, as the references', () => {
    let seed = 1
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
    const angles = Array.from({ length: 5000 }, () => pickRotation(200, CLOUD_SIZE, random))
    const share = (test: (a: number) => boolean) => angles.filter(test).length / angles.length
    expect(share((a) => a === 0)).toBeCloseTo(1 - ROTATION.tilted - ROTATION.vertical, 1)
    expect(share((a) => Math.abs(a) === Math.PI / 2)).toBeCloseTo(ROTATION.vertical, 1)
    const tilted = angles.filter((a) => a !== 0 && Math.abs(a) !== Math.PI / 2)
    expect(tilted.length / angles.length).toBeCloseTo(ROTATION.tilted, 1)
    for (const a of tilted) {
      expect(Math.abs(a)).toBeGreaterThanOrEqual(ROTATION.minTilt)
      expect(Math.abs(a)).toBeLessThanOrEqual(ROTATION.maxTilt)
    }
    // Both directions.
    expect(tilted.some((a) => a > 0) && tilted.some((a) => a < 0)).toBe(true)
  })

  it('keeps a word horizontal when it would not fit across the oval turned', () => {
    // Too tall to stand: always horizontal, whatever the dice say.
    expect(pickRotation(CLOUD_SIZE.height, CLOUD_SIZE, () => 0)).toBe(0)
  })

  it('gives every item an angle and keeps two-line sentences horizontal', () => {
    const items = buildCloudItems([
      { text: 'Du är en väldigt snäll och omtänksam vän', count: 3 },
      { text: 'Glad', count: 1 },
    ])
    for (const item of items) expect(typeof item.rotation).toBe('number')
    for (const item of items.filter((i) => i.lines)) expect(item.rotation).toBe(0)
  })

  it('scales placements when redrawing larger for export', () => {
    const transforms: number[][] = []
    const ctx = {
      save: () => {},
      restore: () => {},
      setTransform: (...m: number[]) => transforms.push(m),
      fillRect: () => {},
      beginPath: () => {},
      ellipse: () => {},
      fill: () => {},
      fillText: () => {},
    } as unknown as CanvasRenderingContext2D
    const placement: Placement = {
      index: 0,
      text: 'Glad',
      transform: [0, 1, -1, 0, 100, 50],
      font: '500 40px sans-serif',
      color: PALETTE.navy,
      x: 0,
      y: 0,
    }
    drawPlacements(ctx, 200, 100, [placement], new Set([0]), 2)
    expect(transforms.at(-1)).toEqual([0, 2, -2, 0, 200, 100])
  })
})
