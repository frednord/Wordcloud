/**
 * The "Visa ord" value people see, from 0 (only the largest words) to 100
 * (all words). Inside the app and in saved files the level runs the other
 * way, 0 meaning all words, so older files keep their meaning.
 */
export function shownValue(level: number): number {
  return 100 - Math.round(level * 100)
}

/** The level for a "Visa ord" value from 0 to 100. */
export function levelFor(value: number): number {
  return (100 - value) / 100
}
