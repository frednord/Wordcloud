import type { WordEntry } from './parser'

/** Colours sampled from the reference PDFs. */
export const PALETTE = {
  background: '#f2f2f2',
  yellow: '#f8dd2e',
  coral: '#f07e74',
  navy: '#16519f',
  sky: '#4fcbe9',
} as const

/** How often each text colour appears, roughly as in the references. */
const COLOR_CYCLE: readonly string[] = [
  PALETTE.yellow,
  PALETTE.navy,
  PALETTE.coral,
  PALETTE.sky,
  PALETTE.yellow,
  PALETTE.coral,
  PALETTE.sky,
  PALETTE.navy,
  PALETTE.yellow,
]

export const FONT_FAMILY = '"Fredoka", "Trebuchet MS", "Arial Rounded MT Bold", sans-serif'

export type WordStyle = 'regular' | 'emphasis'

export interface CloudItem {
  text: string
  /** Font size in canvas pixels. */
  size: number
  color: string
  style: WordStyle
}

export interface CloudSize {
  width: number
  height: number
}

/**
 * The oval in the reference PDFs is 45 % of an A4 landscape page wide and
 * 85 % high. At 300 DPI (3508 × 2480 px) that is about 1580 × 2108 px, so the
 * cloud is drawn at that size and scaled down for the preview.
 */
export const CLOUD_SIZE: CloudSize = { width: 1580, height: 2108 }

/** Average glyph width as a share of the font size, for Fredoka. */
const GLYPH_WIDTH_RATIO = 0.55
/** Total number of items to aim for so the oval is filled edge to edge. */
const TARGET_ITEMS = 420
const MAX_COPIES = 40
const MIN_COPIES = 3
/**
 * Upper bound on drawn items. Words that no longer fit are the slowest to
 * try, so long lists are trimmed to keep 1000+ lines fast.
 */
export const MAX_ITEMS = 450
/**
 * How much text area to ask for, as a multiple of the oval's area. Asking for
 * more than fits is what lets the smallest copies fill every gap, but long
 * lists would otherwise be far too big and take ages to lay out.
 */
const AREA_BUDGET = 3
/** The smallest copy is this share of the largest one. */
const SMALLEST_SHARE = 0.1

/** Largest font size at which the text still fits across the oval. */
export function maxFontSizeFor(text: string, size: CloudSize): number {
  const usable = size.width * 0.9
  return usable / (Math.max(text.length, 3) * GLYPH_WIDTH_RATIO)
}

export function minFontSize(size: CloudSize): number {
  return Math.max(10, Math.round(size.width / 110))
}

/**
 * Turns parsed entries into the list of items to draw.
 *
 * Like the references, each entry is repeated at shrinking sizes so a short
 * list still fills the whole shape. Entries entered more often start larger.
 * The list is sorted largest first, which is the order the layout places them.
 */
export function buildCloudItems(entries: readonly WordEntry[], size: CloudSize = CLOUD_SIZE): CloudItem[] {
  if (entries.length === 0) return []

  // Entries arrive most frequent first, so trimming drops the rarest ones.
  const kept = entries.slice(0, MAX_ITEMS)
  const maxCount = Math.max(...kept.map((e) => e.count))
  const wanted = Math.min(MAX_COPIES, Math.max(MIN_COPIES, Math.round(TARGET_ITEMS / kept.length)))
  const copies = Math.max(1, Math.min(wanted, Math.floor(MAX_ITEMS / kept.length)))
  const decay = Math.pow(SMALLEST_SHARE, 1 / Math.max(1, copies - 1))
  const largest = size.width * 0.14
  const smallest = minFontSize(size)

  const items: CloudItem[] = []
  let n = 0
  for (const entry of kept) {
    const relative = maxCount === 1 ? 1 : 0.45 + 0.55 * (entry.count / maxCount)
    const start = Math.min(maxFontSizeFor(entry.text, size), largest) * relative
    for (let k = 0; k < copies; k++) {
      const fontSize = Math.max(smallest, Math.floor(start * Math.pow(decay, k)))
      items.push({
        text: entry.text,
        size: fontSize,
        color: COLOR_CYCLE[n % COLOR_CYCLE.length],
        // About one in six is drawn bold and slanted, as in the references.
        style: n % 6 === 3 ? 'emphasis' : 'regular',
      })
      n++
    }
  }

  const budget = AREA_BUDGET * ovalArea(size)
  const area = estimateArea(items)
  if (area > budget) {
    const scale = Math.sqrt(budget / area)
    for (const item of items) item.size = Math.max(smallest, Math.floor(item.size * scale))
  }

  return items.sort((a, b) => b.size - a.size)
}

export function ovalArea(size: CloudSize): number {
  return (Math.PI / 4) * size.width * size.height
}

/** Rough area the items cover, from font size and text length. */
export function estimateArea(items: readonly CloudItem[]): number {
  return items.reduce((sum, item) => sum + item.size * item.size * item.text.length * GLYPH_WIDTH_RATIO * 1.15, 0)
}

/** The CSS font weight (and style) used for an item. */
export function fontWeightFor(style: WordStyle): string {
  return style === 'emphasis' ? 'italic 700' : '500'
}

export interface RenderOptions {
  /** Called with a value from 0 to 1 as words are placed. */
  onProgress?: (share: number) => void
}

async function loadFonts(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return
  await Promise.all([
    document.fonts.load('500 40px "Fredoka"', 'åäö'),
    document.fonts.load('italic 700 40px "Fredoka"', 'åäö'),
  ])
}

/** Paints the white page with the grey oval the words are placed in. */
export function paintOval(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = PALETTE.background
  ctx.beginPath()
  ctx.ellipse(width / 2, height / 2, width / 2 - 2, height / 2 - 2, 0, 0, Math.PI * 2)
  ctx.fill()
}

/**
 * Draws the word cloud on the canvas. Words are only placed inside the oval:
 * wordcloud2.js treats every pixel that is not the oval's grey as taken.
 */
export async function renderCloud(
  canvas: HTMLCanvasElement,
  items: readonly CloudItem[],
  options: RenderOptions = {},
): Promise<void> {
  const { default: WordCloud } = await import('wordcloud')
  await loadFonts()

  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas stöds inte i den här webbläsaren.')
  canvas.width = CLOUD_SIZE.width
  canvas.height = CLOUD_SIZE.height
  paintOval(ctx, canvas.width, canvas.height)

  const total = items.length
  let placed = 0

  await new Promise<void>((resolve) => {
    const onDrawn = () => {
      placed++
      if (placed % 10 === 0) options.onProgress?.(Math.min(1, placed / total))
    }
    const onStop = () => {
      canvas.removeEventListener('wordclouddrawn', onDrawn)
      canvas.removeEventListener('wordcloudstop', onStop)
      options.onProgress?.(1)
      resolve()
    }
    canvas.addEventListener('wordclouddrawn', onDrawn)
    canvas.addEventListener('wordcloudstop', onStop)

    WordCloud(canvas, {
      list: items.map((item, i) => [item.text, item.size, i]),
      fontFamily: FONT_FAMILY,
      fontWeight: (_word, _weight, _size, extra) => fontWeightFor(items[extra[0] as number].style),
      color: (_word, _weight, _size, _distance, _theta, extra) => items[extra[0] as number].color,
      weightFactor: 1,
      minSize: 0,
      clearCanvas: false,
      backgroundColor: PALETTE.background,
      gridSize: 8,
      rotateRatio: 0.55,
      rotationSteps: 3,
      minRotation: -Math.PI / 2,
      maxRotation: Math.PI / 2,
      shuffle: true,
      drawOutOfBound: false,
      wait: 0,
    })
  })
}
