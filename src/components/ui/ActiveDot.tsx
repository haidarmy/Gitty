import type { Theme } from "../../theme"

export interface ActiveDotProps {
  theme: Theme
  /** The row is the current repository, theme or branch. */
  active: boolean
  /** The row is under the cursor, so it sits on the filled highlight bar. */
  selected: boolean
}

/** The gutter of a picker row: a dot marks the current item, as in opencode. Render inside a `<text>`. */
export function ActiveDot({ theme, active, selected }: ActiveDotProps) {
  return <span fg={selected ? theme.backgroundPanel : theme.primary}>{active ? "● " : "  "}</span>
}
