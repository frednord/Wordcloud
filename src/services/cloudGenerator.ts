import type { WordEntry } from './parser'
import { DEFAULT_FONTS, FONTS, cssFamily, fontById, fontPicker, loadFontFiles, widestFont, type FontId } from './fonts'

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
  /**
   * How important the item is, from 0 to 1: how often the entry was entered
   * and which copy this is. Text length plays no part, so long sentences are
   * not hidden before short words just because they are drawn smaller.
   */
  importance: number
  /** Position of the entry in the list, most frequent first. Breaks ties. */
  entry: number
  /**
   * Set when a long sentence is drawn on two lines. The lines are kept
   * together as one horizontal block with extra space around it, so they
   * read as one sentence.
   */
  lines?: [string, string]
  /** The font the item is drawn in. Missing in older saves, which used Fredoka. */
  font?: FontId
  /**
   * The angle the item is drawn at, in radians: 0 is horizontal. Missing in
   * older saves, which then get an angle when they are laid out again.
   */
  rotation?: number
}

export interface CloudSize {
  width: number
  height: number
}

/**
 * The reference PDFs hold a tall oval, but only because the picture is
 * printed turned a quarter turn: turned upright, most text is horizontal and
 * the oval is wider than high, 4 : 3. The cloud is drawn lying down, at
 * 2108 × 1580 px, and redrawn larger for export (see EXPORT_SCALE).
 */
export const CLOUD_SIZE: CloudSize = { width: 2108, height: 1580 }

/** The standing oval that clouds saved before the oval was turned were drawn in. */
export const LEGACY_CLOUD_SIZE: CloudSize = { width: 1580, height: 2108 }

/**
 * Exports redraw the cloud this much larger, so it fills the height of an A4
 * landscape page at 300 DPI without being scaled up.
 */
export const EXPORT_SCALE = 4 / 3

/**
 * How words are turned, measured in the three reference PDFs (turned
 * upright): about 70 % lie horizontal, about 22 % are tilted between 15° and
 * 50° either way, and about 8 % stand vertical.
 */
export const ROTATION = {
  tilted: 0.22,
  vertical: 0.08,
  minTilt: (15 * Math.PI) / 180,
  maxTilt: (50 * Math.PI) / 180,
} as const

/**
 * Picks an angle for a word, in radians, with the shares in ROTATION. A word
 * that would not fit across the oval at that angle is drawn horizontal.
 * `length` is the word's estimated width in pixels.
 */
export function pickRotation(length: number, size: CloudSize, random: () => number = Math.random): number {
  const roll = random()
  const sign = random() < 0.5 ? -1 : 1
  let angle = 0
  if (roll < ROTATION.vertical) angle = sign * (Math.PI / 2)
  else if (roll < ROTATION.vertical + ROTATION.tilted)
    angle = sign * (ROTATION.minTilt + random() * (ROTATION.maxTilt - ROTATION.minTilt))
  if (angle === 0) return 0
  const fits =
    Math.abs(length * Math.cos(angle)) <= size.width * 0.8 && Math.abs(length * Math.sin(angle)) <= size.height * 0.8
  return fits ? angle : 0
}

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

/**
 * Largest font size at which the text still fits across the oval. `width`
 * is how wide the font runs compared with Fredoka.
 */
export function maxFontSizeFor(text: string, size: CloudSize, width = 1): number {
  const usable = size.width * 0.9
  return usable / (Math.max(text.length, 3) * GLYPH_WIDTH_RATIO * width)
}

/** How wide an item's font runs compared with Fredoka. */
function widthOf(item: Pick<CloudItem, 'font'>): number {
  return item.font ? fontById(item.font).width : 1
}

export function minFontSize(size: CloudSize): number {
  return Math.max(10, Math.round(size.width / 110))
}

/** Sentences this long or longer may be split over two lines. */
export const MULTILINE_MIN_LENGTH = 20
/** Only this many of the largest copies of a sentence are split. */
const MULTILINE_COPIES = 3
/** At most this many two-line blocks in one cloud, to keep the layout fast. */
export const MAX_BLOCKS = 30
/** Line spacing of a two-line block, as a share of the font size. */
export const BLOCK_LINE_HEIGHT = 0.98
/** Free space kept around a two-line block, as a share of the font size. */
export const BLOCK_PADDING = 0.35

/**
 * Splits a sentence into two lines of about the same length, at a space.
 * Returns null for text that is too short or has no space to split at.
 */
export function splitInTwo(text: string): [string, string] | null {
  if (text.length < MULTILINE_MIN_LENGTH) return null
  let best: [string, string] | null = null
  let bestLongest = Infinity
  for (let i = text.indexOf(' '); i > 0; i = text.indexOf(' ', i + 1)) {
    const first = text.slice(0, i).trim()
    const second = text.slice(i + 1).trim()
    const longest = Math.max(first.length, second.length)
    if (first && second && longest < bestLongest) {
      best = [first, second]
      bestLongest = longest
    }
  }
  return best
}

/** The text that sets an item's width: its longest line. */
export function widestLine(item: Pick<CloudItem, 'text' | 'lines'>): string {
  if (!item.lines) return item.text
  return item.lines[0].length >= item.lines[1].length ? item.lines[0] : item.lines[1]
}

/**
 * Turns parsed entries into the list of items to draw.
 *
 * Like the references, each entry is repeated at shrinking sizes so a short
 * list still fills the whole shape. Entries entered more often start larger.
 * The list is sorted largest first, which is the order the layout places them.
 */
export interface BuildOptions {
  /** Split long sentences over two lines. On by default. */
  splitLines?: boolean
  /** The fonts to use. Defaults to the ones that look like the references. */
  fonts?: readonly FontId[]
}

export function buildCloudItems(
  entries: readonly WordEntry[],
  size: CloudSize = CLOUD_SIZE,
  { splitLines = true, fonts = DEFAULT_FONTS }: BuildOptions = {},
): CloudItem[] {
  if (entries.length === 0) return []

  // Entries arrive most frequent first, so trimming drops the rarest ones.
  const kept = entries.slice(0, MAX_ITEMS)
  const maxCount = Math.max(...kept.map((e) => e.count))
  const wanted = Math.min(MAX_COPIES, Math.max(MIN_COPIES, Math.round(TARGET_ITEMS / kept.length)))
  const copies = Math.max(1, Math.min(wanted, Math.floor(MAX_ITEMS / kept.length)))
  const decay = Math.pow(SMALLEST_SHARE, 1 / Math.max(1, copies - 1))
  // The oval's short side sets the largest size, so lying or standing makes no difference.
  const largest = Math.min(size.width, size.height) * 0.14
  const smallest = minFontSize(size)
  const pickFont = fontPicker(fonts)
  // Copies of one entry use different fonts, so size them for the widest.
  const width = widestFont(fonts)

  const items: CloudItem[] = []
  let n = 0
  let blocks = 0
  for (const [entryIndex, entry] of kept.entries()) {
    const relative = maxCount === 1 ? 1 : 0.45 + 0.55 * (entry.count / maxCount)
    const split = splitLines ? splitInTwo(entry.text) : null
    const lines = split && blocks < MAX_BLOCKS ? split : undefined
    if (lines) blocks += 1
    const oneLineCap = maxFontSizeFor(entry.text, size, width)
    // A split sentence may be as large as its longest line allows.
    const cap = lines ? maxFontSizeFor(widestLine({ text: entry.text, lines }), size, width) : oneLineCap
    const start = Math.min(cap, largest) * relative
    for (let k = 0; k < copies; k++) {
      const twoLines = lines !== undefined && k < MULTILINE_COPIES
      const fontSize = Math.max(smallest, Math.floor(Math.min(start * Math.pow(decay, k), twoLines ? cap : oneLineCap)))
      const font = pickFont(n)
      items.push({
        text: entry.text,
        size: fontSize,
        color: COLOR_CYCLE[n % COLOR_CYCLE.length],
        // Script fonts stand out, like the bold script words in the references.
        style: fontById(font).kind === 'script' ? 'emphasis' : 'regular',
        font,
        importance: relative * Math.pow(decay, k),
        entry: entryIndex,
        ...(twoLines ? { lines } : {}),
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
  // Splitting only helps when the sentence can be drawn fairly large.
  for (const item of items) {
    if (item.lines && item.size < 3 * smallest) {
      delete item.lines
      item.size = Math.max(smallest, Math.min(item.size, Math.floor(maxFontSizeFor(item.text, size, width))))
    }
  }
  // Two-line sentences always lie horizontal, so they read as one sentence.
  for (const item of items) item.rotation = item.lines ? 0 : pickRotation(textLength(item), size)

  return items.sort((a, b) => b.size - a.size)
}

/** How many items stay at the far right of the slider, at most. */
export const FEWEST_ITEMS = 10

/**
 * Which items to show for a slider level from 0 (everything) to 1 (only the
 * most important). Fewer and fewer of the small extra copies are kept until
 * only one of each entry is left, and with many entries only the most
 * frequent ones. The count falls geometrically, so every step of the slider
 * feels the same. Returns indices into `items`.
 *
 * Pass `placed` (the items that actually got a spot in the oval) to choose
 * only among those, so an entry whose largest copy did not fit still shows.
 */
export function visibleIndices(items: readonly CloudItem[], level: number, placed?: ReadonlySet<number>): Set<number> {
  const clamped = Math.min(1, Math.max(0, level))
  const byImportance = (a: { item: CloudItem }, b: { item: CloudItem }) =>
    b.item.importance - a.item.importance || a.item.entry - b.item.entry
  const ranked = items
    .map((item, index) => ({ item, index }))
    .filter((r) => !placed || placed.has(r.index))
    .sort(byImportance)
  const total = ranked.length
  if (total === 0) return new Set()

  // The largest copy of the most important entries is shown at every level.
  const seen = new Set<number>()
  const firsts: typeof ranked = []
  for (const r of ranked) {
    if (seen.has(r.item.entry)) continue
    seen.add(r.item.entry)
    firsts.push(r)
  }
  const fewest = Math.min(firsts.length, FEWEST_ITEMS)
  const always = firsts.slice(0, fewest)
  const keep = Math.max(fewest, Math.round(total * Math.pow(fewest / total, clamped)))

  const shown = new Set(always.map((r) => r.index))
  for (const r of ranked) {
    if (shown.size >= keep) break
    shown.add(r.index)
  }
  return shown
}

/** How much of the oval the remaining items should cover when they are enlarged. */
const FILL_SHARE = 0.85
/** Never make an enlarged item larger than this share of the oval's width. */
const LARGEST_ENLARGED = 0.3

/**
 * Enlarges a reduced list so it fills the oval again. Each item keeps its
 * size relative to the others but never grows wider than the oval. Lists
 * that already fill the oval are returned unchanged. Sorted largest first.
 */
export function fillOval(items: readonly CloudItem[], size: CloudSize = CLOUD_SIZE): CloudItem[] {
  const area = estimateArea(items)
  const target = FILL_SHARE * ovalArea(size)
  const scale = area > 0 && area < target ? Math.sqrt(target / area) : 1
  return items
    .map((item) => {
      if (scale === 1) return { ...item }
      const cap = Math.min(maxFontSizeFor(widestLine(item), size, widthOf(item)) * 0.85, size.width * LARGEST_ENLARGED)
      return { ...item, size: Math.max(item.size, Math.floor(Math.min(item.size * scale, cap))) }
    })
    .sort((a, b) => b.size - a.size)
}

/**
 * The items to lay out for a slider level when the layout is not locked:
 * the shown ones, enlarged to fill the oval. At the far left the list is
 * returned as it is, so the cloud looks just like without the slider.
 */
export function itemsForLevel(items: readonly CloudItem[], level: number, size: CloudSize = CLOUD_SIZE): CloudItem[] {
  const shown = visibleIndices(items, level)
  if (shown.size === items.length) return [...items]
  return fillOval(
    items.filter((_, i) => shown.has(i)),
    size,
  )
}

export function ovalArea(size: CloudSize): number {
  return (Math.PI / 4) * size.width * size.height
}

/** Rough width of an item's text in pixels, from font size and text length. */
export function textLength(item: Pick<CloudItem, 'text' | 'lines' | 'size' | 'font'>): number {
  return widestLine(item).length * GLYPH_WIDTH_RATIO * widthOf(item) * item.size
}

/** Rough area the items cover, from font size and text length. */
export function estimateArea(items: readonly CloudItem[]): number {
  return items.reduce((sum, item) => {
    const glyph = GLYPH_WIDTH_RATIO * widthOf(item)
    if (!item.lines) return sum + item.size * item.size * item.text.length * glyph * 1.15
    const pad = 2 * BLOCK_PADDING * item.size
    const width = widestLine(item).length * glyph * item.size + pad
    return sum + width * (2 * BLOCK_LINE_HEIGHT * item.size + pad)
  }, 0)
}

/** The CSS font weight (and style) used for an item. */
export function fontWeightFor(item: Pick<CloudItem, 'style' | 'font'>): string {
  if (item.font) return String(fontById(item.font).weight)
  // Older saves had no font: Fredoka, with bold italic for emphasis.
  return item.style === 'emphasis' ? 'italic 700' : '500'
}

/** The CSS font family list used for an item. */
export function fontFamilyFor(item: Pick<CloudItem, 'font'>): string {
  return item.font ? cssFamily(item.font) : FONT_FAMILY
}

/**
 * wordcloud2.js only takes one font family for the whole cloud. It is given
 * this placeholder, and while a cloud is drawn, setting a canvas font
 * swaps it for the family of the word being placed.
 */
const FAMILY_PLACEHOLDER = '__wordcloud_family__'

export interface RenderOptions {
  /** Called with a value from 0 to 1 as words are placed. */
  onProgress?: (share: number) => void
}

/** A canvas transform as [a, b, c, d, e, f], plain numbers so it can be saved as JSON. */
export type Matrix = [number, number, number, number, number, number]

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0]

/** Where one item ended up, so the cloud can be redrawn without moving it. */
export interface Placement {
  /** Index into the items that were rendered. */
  index: number
  text: string
  transform: Matrix
  font: string
  color: string
  x: number
  y: number
}

function toMatrix(m: DOMMatrix): Matrix {
  return [m.a, m.b, m.c, m.d, m.e, m.f]
}

/** A finished cloud: what was laid out and where, enough to redraw it exactly. */
export interface CloudLayout {
  /** The items that were laid out. */
  items: CloudItem[]
  placements: Placement[]
  /** True when every item was laid out, so the slider can hide words in place. */
  full: boolean
  /** The canvas the cloud was drawn on. Missing in older saves, which used LEGACY_CLOUD_SIZE. */
  size?: CloudSize
}

/** The canvas size a layout was drawn on. */
export function layoutSize(layout: Pick<CloudLayout, 'size'>): CloudSize {
  return layout.size ?? LEGACY_CLOUD_SIZE
}

/** Which laid-out items to draw at a slider level. */
export function visibleInLayout(layout: CloudLayout, level: number): Set<number> {
  const placed = new Set(layout.placements.map((p) => p.index))
  // A layout of only the shown words was made for its level: draw all of it.
  return layout.full ? visibleIndices(layout.items, level, placed) : placed
}

/** Loads the fonts the items use, and Fredoka for older saves and the PDF title. */
export async function loadFonts(items: readonly Pick<CloudItem, 'font'>[] = []): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return
  const ids = new Set<FontId>(['fredoka'])
  for (const item of items) if (item.font) ids.add(item.font)
  await Promise.all([loadFontFiles([...ids]), document.fonts.load('italic 700 40px "Fredoka"', 'åäö').catch(() => [])])
}

/** The font families named in saved placements, so a reopened cloud can load them first. */
export function fontsInPlacements(placements: readonly Pick<Placement, 'font'>[]): FontId[] {
  const ids = new Set<FontId>()
  for (const p of placements) {
    for (const option of FONTS) if (p.font.includes(option.family)) ids.add(option.id)
  }
  return [...ids]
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

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** The CSS font for an item at its size. */
export function fontFor(item: CloudItem): string {
  return `${fontWeightFor(item)} ${item.size}px ${fontFamilyFor(item)}`
}

export type LayoutStep = { kind: 'words'; indices: number[] } | { kind: 'block'; index: number; early: boolean }

/**
 * Splits the size-sorted items into steps: runs of one-line words that
 * wordcloud2.js places, and two-line blocks that this module places itself.
 * A block needs a large free box, which is hard to find once the oval fills
 * up, so the largest block of each sentence is placed first, somewhere in
 * the oval. The other blocks take their turn by size like any other word.
 */
export function layoutSteps(items: readonly CloudItem[]): LayoutStep[] {
  const early: LayoutStep[] = []
  const steps: LayoutStep[] = []
  const seen = new Set<number>()
  items.forEach((item, index) => {
    if (item.lines) {
      const first = !seen.has(item.entry)
      seen.add(item.entry)
      ;(first ? early : steps).push({ kind: 'block', index, early: first })
      return
    }
    const last = steps[steps.length - 1]
    if (last?.kind === 'words') last.indices.push(index)
    else steps.push({ kind: 'words', indices: [index] })
  })
  return [...early, ...steps]
}

/** True when the rectangle lies inside the ellipse that fills the canvas. */
export function insideOval(rect: Rect, width: number, height: number): boolean {
  const rx = width / 2 - 2
  const ry = height / 2 - 2
  const corners = [
    [rect.x, rect.y],
    [rect.x + rect.width, rect.y],
    [rect.x, rect.y + rect.height],
    [rect.x + rect.width, rect.y + rect.height],
  ]
  return corners.every(([x, y]) => ((x - width / 2) / rx) ** 2 + ((y - height / 2) / ry) ** 2 <= 1)
}

/** True when every sampled pixel in the rectangle is still the oval's grey. */
function isFree(data: Uint8ClampedArray, canvasWidth: number, rect: Rect, background: readonly number[]): boolean {
  const step = 4
  const x0 = Math.floor(rect.x)
  const y0 = Math.floor(rect.y)
  const x1 = Math.ceil(rect.x + rect.width)
  const y1 = Math.ceil(rect.y + rect.height)
  for (let y = y0; y <= y1; y += step) {
    for (let x = x0; x <= x1; x += step) {
      const i = (y * canvasWidth + x) * 4
      if (data[i] !== background[0] || data[i + 1] !== background[1] || data[i + 2] !== background[2]) return false
    }
  }
  return true
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Where a two-line block goes: its padded box and where each line starts. */
interface BlockSpot {
  box: Rect
  lines: { text: string; x: number; y: number }[]
}

/**
 * Finds a free spot for a two-line block, searching outward from the
 * middle of the oval like wordcloud2.js does. Returns null when it does not fit.
 */
function findBlockSpot(
  ctx: CanvasRenderingContext2D,
  item: CloudItem & { lines: [string, string] },
  anywhere: boolean,
): BlockSpot | null {
  const { width, height } = ctx.canvas
  ctx.font = fontFor(item)
  const widths = item.lines.map((line) => ctx.measureText(line).width)
  const lineHeight = BLOCK_LINE_HEIGHT * item.size
  const pad = BLOCK_PADDING * item.size
  const boxWidth = Math.max(...widths) + 2 * pad
  const boxHeight = 2 * lineHeight + 2 * pad
  const data = ctx.getImageData(0, 0, width, height).data
  const background = hexToRgb(PALETTE.background)
  const spotAt = (cx: number, cy: number): BlockSpot | null => {
    const box = { x: cx - boxWidth / 2, y: cy - boxHeight / 2, width: boxWidth, height: boxHeight }
    if (!insideOval(box, width, height) || !isFree(data, width, box, background)) return null
    return {
      box,
      lines: item.lines.map((text, i) => ({ text, x: cx - widths[i] / 2, y: cy + (i - 0.5) * lineHeight })),
    }
  }
  if (anywhere) {
    // A random point in the oval, so the middle is left for the largest words.
    for (let t = 0; t < 300; t++) {
      const r = Math.sqrt(Math.random())
      const angle = Math.random() * Math.PI * 2
      const spot = spotAt(
        width / 2 + (r * Math.cos(angle) * width) / 2,
        height / 2 + (r * Math.sin(angle) * height) / 2,
      )
      if (spot) return spot
    }
  }
  const maxRadius = Math.hypot(width, height) / 2
  const offset = Math.random() * Math.PI * 2
  for (let r = 0; r < maxRadius; r += 12) {
    const tries = Math.max(1, Math.round((2 * Math.PI * r) / 24))
    for (let t = 0; t < tries; t++) {
      const angle = offset + (t / tries) * Math.PI * 2
      // Squash the circle to the oval's proportions.
      const spot = spotAt(width / 2 + r * Math.cos(angle) * (width / height), height / 2 + r * Math.sin(angle))
      if (spot) return spot
    }
  }
  return null
}

/**
 * Draws the word cloud on the canvas. Words are only placed inside the oval:
 * wordcloud2.js treats every pixel that is not the oval's grey as taken.
 * Two-line sentences are placed by this module in their turn; while the
 * rest is laid out their box is painted white, which keeps other words out
 * of the space around them, and turned back to grey at the end.
 */
export async function renderCloud(
  canvas: HTMLCanvasElement,
  items: readonly CloudItem[],
  options: RenderOptions = {},
): Promise<Placement[]> {
  const { default: WordCloud } = await import('wordcloud')
  await loadFonts(items)

  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas stöds inte i den här webbläsaren.')
  canvas.width = CLOUD_SIZE.width
  canvas.height = CLOUD_SIZE.height
  paintOval(ctx, canvas.width, canvas.height)

  const total = items.length
  let placed = 0
  const report = () => {
    placed++
    if (placed % 10 === 0) options.onProgress?.(Math.min(1, placed / total))
  }
  const placements: Placement[] = []
  const blocks: { spot: BlockSpot; item: CloudItem }[] = []
  // Swap the placeholder family for the current word's family whenever a
  // canvas font is set. This covers the hidden canvas wordcloud2.js measures on.
  let family = FONT_FAMILY
  const proto = CanvasRenderingContext2D.prototype
  const fontProperty = Object.getOwnPropertyDescriptor(proto, 'font')
  if (fontProperty?.set && fontProperty.get) {
    const setFont = fontProperty.set
    Object.defineProperty(proto, 'font', {
      ...fontProperty,
      set(this: CanvasRenderingContext2D, value: string) {
        setFont.call(this, value.includes(FAMILY_PLACEHOLDER) ? value.replace(FAMILY_PLACEHOLDER, family) : value)
      },
    })
  }
  // wordcloud2.js asks for an item's colour just before it fills its text,
  // so the colour callback tells which item the next fillText belongs to.
  let current = -1
  const fillText = ctx.fillText.bind(ctx)
  ctx.fillText = (text: string, x: number, y: number, maxWidth?: number) => {
    if (current >= 0) {
      placements.push({
        index: current,
        text,
        transform: toMatrix(ctx.getTransform()),
        font: ctx.font,
        color: String(ctx.fillStyle),
        x,
        y,
      })
    }
    fillText(text, x, y, maxWidth)
  }

  const placeWords = (indices: number[]) =>
    new Promise<void>((resolve) => {
      const onStop = () => {
        canvas.removeEventListener('wordclouddrawn', report)
        canvas.removeEventListener('wordcloudstop', onStop)
        resolve()
      }
      canvas.addEventListener('wordclouddrawn', report)
      canvas.addEventListener('wordcloudstop', onStop)

      WordCloud(canvas, {
        list: indices.map((i) => [items[i].text, items[i].size, i]),
        fontFamily: FAMILY_PLACEHOLDER,
        // Called just before the font is set, both to measure and to draw a word.
        fontWeight: (_word, _weight, _size, extra) => {
          const item = items[extra[0] as number]
          family = fontFamilyFor(item)
          return fontWeightFor(item)
        },
        color: (_word, _weight, _size, _distance, _theta, extra) => {
          current = extra[0] as number
          return items[current].color
        },
        weightFactor: 1,
        minSize: 0,
        clearCanvas: false,
        backgroundColor: PALETTE.background,
        gridSize: 8,
        // Each item carries its own angle. Older saved items get one here.
        rotation: (_word, _weight, extra) => {
          const item = items[extra[0] as number]
          return item.rotation ?? (item.lines ? 0 : pickRotation(textLength(item), CLOUD_SIZE))
        },
        // The search for a free spot spreads out in the oval's proportions.
        ellipticity: CLOUD_SIZE.height / CLOUD_SIZE.width,
        shuffle: true,
        drawOutOfBound: false,
        wait: 0,
      })
    })

  const drawBlock = (spot: BlockSpot, item: CloudItem, boxColor: string) => {
    ctx.fillStyle = boxColor
    ctx.fillRect(spot.box.x, spot.box.y, spot.box.width, spot.box.height)
    ctx.font = fontFor(item)
    ctx.fillStyle = item.color
    ctx.textBaseline = 'middle'
    for (const line of spot.lines) fillText(line.text, line.x, line.y)
  }

  try {
    for (const step of layoutSteps(items)) {
      if (step.kind === 'words') {
        await placeWords(step.indices)
        continue
      }
      const item = items[step.index]
      const spot = item.lines ? findBlockSpot(ctx, { ...item, lines: item.lines }, step.early) : null
      if (spot) {
        drawBlock(spot, item, '#ffffff')
        blocks.push({ spot, item })
        for (const line of spot.lines) {
          placements.push({
            index: step.index,
            text: line.text,
            transform: IDENTITY,
            font: fontFor(item),
            color: item.color,
            x: line.x,
            y: line.y,
          })
        }
      }
      report()
    }
    for (const { spot, item } of blocks) drawBlock(spot, item, PALETTE.background)
  } finally {
    ctx.fillText = fillText
    if (fontProperty) Object.defineProperty(proto, 'font', fontProperty)
  }
  options.onProgress?.(1)
  return placements
}

/**
 * Redraws an earlier cloud from its placements, showing only some items.
 * Nothing moves, so this is how the slider hides words when the layout is locked.
 */
export function drawPlacements(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  placements: readonly Placement[],
  visible: ReadonlySet<number>,
  scale = 1,
): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  paintOval(ctx, width, height)
  ctx.textBaseline = 'middle'
  for (const p of placements) {
    if (!visible.has(p.index)) continue
    const [a, b, c, d, e, f] = p.transform
    ctx.setTransform(a * scale, b * scale, c * scale, d * scale, e * scale, f * scale)
    ctx.font = p.font
    ctx.fillStyle = p.color
    ctx.fillText(p.text, p.x, p.y)
  }
  ctx.restore()
}

/**
 * Redraws a layout on a new canvas `scale` times larger, for export. The
 * words are drawn again as text, so they stay sharp.
 */
export function drawLayoutCanvas(
  layout: CloudLayout,
  visible: ReadonlySet<number>,
  scale: number = EXPORT_SCALE,
): HTMLCanvasElement {
  const size = layoutSize(layout)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(size.width * scale)
  canvas.height = Math.round(size.height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas stöds inte i den här webbläsaren.')
  drawPlacements(ctx, canvas.width, canvas.height, layout.placements, visible, scale)
  return canvas
}
