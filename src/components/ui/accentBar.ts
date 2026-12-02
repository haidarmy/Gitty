import type { BorderCharacters } from "@opentui/core"

/** The half-block that marks focused inputs and selected rows. */
export const ACCENT_BAR = "▌"

export const ACCENT_BORDER_CHARS: BorderCharacters = {
  topLeft: " ", topRight: " ", bottomLeft: " ", bottomRight: " ", horizontal: " ", vertical: ACCENT_BAR,
  topT: " ", bottomT: " ", leftT: " ", rightT: " ", cross: " ",
}
