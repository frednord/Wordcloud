/**
 * The fonts a cloud can be drawn in. All are free (SIL Open Font License)
 * from Google Fonts, bundled with the app through @fontsource, so nothing is
 * fetched from Google. Every one has å, ä and ö.
 */

export type FontKind = 'sans' | 'serif' | 'script'

export interface FontOption {
  id: FontId
  /** The CSS font family name. */
  family: string
  /** Short name for the picker. */
  label: string
  /** The weight the cloud uses. */
  weight: number
  kind: FontKind
  /** Short Swedish description, shown under the name. */
  description: string
  /**
   * How wide the font runs compared with Fredoka at the weight above,
   * measured on Swedish sample text. Used to keep long text inside the oval.
   */
  width: number
}

export const FONT_IDS = [
  'quicksand',
  'pacifico',
  'fredoka',
  'nunito',
  'open-sans',
  'montserrat',
  'oswald',
  'playfair-display',
  'courgette',
  'caveat',
] as const

export type FontId = (typeof FONT_IDS)[number]

export const FONTS: readonly FontOption[] = [
  {
    id: 'quicksand',
    family: 'Quicksand',
    label: 'Quicksand',
    weight: 500,
    kind: 'sans',
    description: 'Rundad, tunn',
    width: 1.06,
  },
  {
    id: 'pacifico',
    family: 'Pacifico',
    label: 'Pacifico',
    weight: 400,
    kind: 'script',
    description: 'Skrivstil',
    width: 0.97,
  },
  { id: 'fredoka', family: 'Fredoka', label: 'Fredoka', weight: 500, kind: 'sans', description: 'Rundad', width: 1 },
  { id: 'nunito', family: 'Nunito', label: 'Nunito', weight: 600, kind: 'sans', description: 'Mjuk', width: 1.03 },
  {
    id: 'open-sans',
    family: 'Open Sans',
    label: 'Open Sans',
    weight: 500,
    kind: 'sans',
    description: 'Neutral',
    width: 1.05,
  },
  {
    id: 'montserrat',
    family: 'Montserrat',
    label: 'Montserrat',
    weight: 600,
    kind: 'sans',
    description: 'Kraftig',
    width: 1.15,
  },
  { id: 'oswald', family: 'Oswald', label: 'Oswald', weight: 500, kind: 'sans', description: 'Smal', width: 0.85 },
  {
    id: 'playfair-display',
    family: 'Playfair Display',
    label: 'Playfair',
    weight: 700,
    kind: 'serif',
    description: 'Elegant',
    width: 1.03,
  },
  {
    id: 'courgette',
    family: 'Courgette',
    label: 'Courgette',
    weight: 400,
    kind: 'script',
    description: 'Lugn skrivstil',
    width: 1,
  },
  {
    id: 'caveat',
    family: 'Caveat',
    label: 'Caveat',
    weight: 700,
    kind: 'script',
    description: 'Handskrift',
    width: 0.78,
  },
]

/** Chosen to look like the reference PDFs: a light round sans and a bold script. */
export const DEFAULT_FONTS: readonly FontId[] = ['quicksand', 'pacifico']

const BY_ID = new Map(FONTS.map((f) => [f.id, f]))

export function fontById(id: FontId): FontOption {
  const font = BY_ID.get(id)
  if (!font) throw new Error(`Okänt typsnitt: ${id}`)
  return font
}

export function isFontId(value: string): value is FontId {
  return BY_ID.has(value as FontId)
}

/** Keeps known fonts, in list order and without repeats. Falls back to the default when nothing is left. */
export function normalizeFonts(ids: readonly string[] | undefined): FontId[] {
  const wanted = new Set(ids ?? [])
  const kept = FONT_IDS.filter((id) => wanted.has(id))
  return kept.length > 0 ? kept : [...DEFAULT_FONTS]
}

/** The CSS font-family list for a font, with fallbacks. */
export function cssFamily(id: FontId): string {
  const font = fontById(id)
  const fallback = font.kind === 'serif' ? 'serif' : font.kind === 'script' ? 'cursive' : 'sans-serif'
  return `"${font.family}", ${fallback}`
}

/**
 * Which font each item gets, by its position in the cloud. When both script
 * fonts and other fonts are chosen, about one in six items is in script, as
 * in the references; the rest share the other fonts. Otherwise the chosen
 * fonts simply take turns.
 */
export function fontPicker(selected: readonly FontId[]): (n: number) => FontId {
  const fonts = normalizeFonts(selected)
  const scripts = fonts.filter((id) => fontById(id).kind === 'script')
  const others = fonts.filter((id) => fontById(id).kind !== 'script')
  if (scripts.length === 0 || others.length === 0) return (n) => fonts[n % fonts.length]
  return (n) => {
    const group = Math.floor(n / 6)
    if (n % 6 === 3) return scripts[group % scripts.length]
    const inGroup = n % 6 < 3 ? n % 6 : (n % 6) - 1
    return others[(group * 5 + inGroup) % others.length]
  }
}

/** The widest of the chosen fonts, as a share of Fredoka's width. */
export function widestFont(selected: readonly FontId[]): number {
  return Math.max(...normalizeFonts(selected).map((id) => fontById(id).width))
}

/** Makes sure the fonts are downloaded, with å, ä and ö, before the canvas uses them. */
export async function loadFontFiles(ids: readonly FontId[]): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return
  await Promise.all(
    ids.map((id) => {
      const font = fontById(id)
      return document.fonts.load(`${font.weight} 40px "${font.family}"`, 'AaÅåÄäÖö').catch(() => [])
    }),
  )
}
