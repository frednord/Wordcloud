import { describe, expect, it } from 'vitest'
import {
  CLOUD_SIZE,
  MAX_ITEMS,
  PALETTE,
  estimateArea,
  ovalArea,
  buildCloudItems,
  fontWeightFor,
  maxFontSizeFor,
  minFontSize,
  paintOval,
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
    expect(items[0].size).toBeLessThanOrEqual(maxFontSizeFor(sentence, CLOUD_SIZE))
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
  it('maps styles to CSS font weights', () => {
    expect(fontWeightFor('regular')).toBe('500')
    expect(fontWeightFor('emphasis')).toBe('italic 700')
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
