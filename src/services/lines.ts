/** Removes line `index` (0-based, split on newlines) from the text. */
export function removeLineAt(text: string, index: number): string {
  const lines = text.split('\n')
  if (index < 0 || index >= lines.length) return text
  lines.splice(index, 1)
  return lines.join('\n')
}

/**
 * Puts `line` back as line `index`, so an undo returns it to where it was even
 * if other lines were typed or removed since. Past the end, it goes last.
 */
export function insertLineAt(text: string, index: number, line: string): string {
  if (text === '') return line
  const lines = text.split('\n')
  // A trailing empty line is where the cursor waits; keep it last.
  const trailing = lines.length > 1 && lines[lines.length - 1] === ''
  const body = trailing ? lines.slice(0, -1) : lines
  body.splice(Math.min(Math.max(index, 0), body.length), 0, line)
  return (trailing ? [...body, ''] : body).join('\n')
}
