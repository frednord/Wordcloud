/** One distinct word or phrase and how many times it was entered. */
export interface WordEntry {
  text: string
  count: number
}

const LINE_SEPARATORS = /[\r\n;]+/
const COMMA_SEPARATOR = /,/

function normalise(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/^[\s"'“”‘’•*\-–—.]+|[\s"'“”‘’•*\-–—.]+$/g, '')
    .trim()
}

/**
 * Splits free text into words and phrases.
 *
 * Each line (or semicolon-separated part) is one entry, so whole sentences
 * like "Du är en snäll vän" stay together. When everything is on a single
 * line, commas separate entries too, so "glad, snäll, rolig" works.
 */
export function splitEntries(input: string): string[] {
  const lines = input.split(LINE_SEPARATORS)
  const nonEmpty = lines.map(normalise).filter((line) => line.length > 0)
  const parts = nonEmpty.length === 1 ? nonEmpty[0].split(COMMA_SEPARATOR) : nonEmpty
  return parts.map(normalise).filter((part) => part.length > 0)
}

/**
 * Groups entries case-insensitively (Swedish collation, so å/ä/ö are kept
 * distinct from a/o) and counts them. The first spelling seen is kept.
 * The result is sorted by count, highest first, then by first appearance.
 */
export function parseInput(input: string): WordEntry[] {
  const byKey = new Map<string, WordEntry>()
  for (const text of splitEntries(input)) {
    const key = text.toLocaleLowerCase('sv-SE')
    const existing = byKey.get(key)
    if (existing) {
      existing.count += 1
    } else {
      byKey.set(key, { text, count: 1 })
    }
  }
  // Array.prototype.sort is stable, so ties keep their input order.
  return [...byKey.values()].sort((a, b) => b.count - a.count)
}

/**
 * Describes how many distinct and how many entries in total were typed,
 * with Swedish singular/plural, e.g. "3 unika rader av totalt 5 rader".
 */
export function describeLineCount(entries: readonly WordEntry[]): string {
  const unique = entries.length
  const total = entries.reduce((sum, entry) => sum + entry.count, 0)
  const uniquePart = unique === 1 ? '1 unik rad' : `${unique} unika rader`
  const totalPart = total === 1 ? '1 rad' : `${total} rader`
  return `${uniquePart} av totalt ${totalPart}`
}
