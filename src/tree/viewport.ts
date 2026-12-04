/**
 * Top row of a scrolled view of `total` rows, `height` tall: as close to `offset` as possible
 * while staying inside the content and keeping `cursorRow` visible. All rows are absolute.
 */
export function followCursorOffset(offset: number, cursorRow: number, total: number, height: number): number {
  const rows = Math.max(1, height)
  let top = Math.min(Math.max(0, offset), Math.max(0, total - rows))
  if (cursorRow < top) top = cursorRow
  if (cursorRow >= top + rows) top = cursorRow - rows + 1
  return Math.max(0, top)
}
