/**
 * The "Visa ord" value people see and saved files hold, from 0 (only the
 * largest words) to 100 (all words). Inside the app the layout code uses a
 * level that runs the other way, from 0 (all words) to 1.
 */
export function shownValue(level: number): number {
  return 100 - Math.round(level * 100)
}

/** The level for a "Visa ord" value from 0 to 100. */
export function levelFor(value: number): number {
  return (100 - value) / 100
}
