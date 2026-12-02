import { SETTINGS_SUPPORT_NERD } from "../components/overlays/SettingsModal"
import type { CommandId } from "../components/overlays/CommandPalette"
import type { OverlayState, SetOverlay } from "../hooks/types"
import { filterSettings, type SettingId } from "../tree/settings"
import type { KeyEvent, KeyboardContext } from "./types"

/** Applies a setting with the command it shares, then shows the menu again with the new value. */
export function runSetting(
  execute: (id: CommandId) => void,
  setOverlay: SetOverlay,
  menu: Extract<OverlayState, { kind: "settings" }>,
  id: SettingId,
): void {
  execute(id)
  // The setting may have opened something of its own (the theme picker, a moved list); keep that.
  setOverlay((prev) => (prev === null ? menu : prev))
}

/** Settings menu keys: the palette's list keys, except that Esc goes back to the palette. */
export function handleSettingsKey(ctx: KeyboardContext, key: KeyEvent): boolean {
  const { overlay, setOverlay } = ctx
  if (overlay?.kind !== "settings") return false
  const items = filterSettings(overlay.query, SETTINGS_SUPPORT_NERD)
  const move = (to: number) =>
    setOverlay((prev) =>
      prev?.kind === "settings" ? { ...prev, selectedIndex: Math.max(0, Math.min(items.length - 1, to)) } : prev,
    )

  // Other keys are typing for the search box.
  if (key.name === "escape") {
    key.preventDefault()
    setOverlay({ kind: "help" })
  } else if (key.name === "up" || key.name === "kpup") {
    key.preventDefault()
    move(overlay.selectedIndex - 1)
  } else if (key.name === "down" || key.name === "kpdown") {
    key.preventDefault()
    move(overlay.selectedIndex + 1)
  } else if (key.name === "return" || key.name === "enter") {
    key.preventDefault()
    const chosen = items[overlay.selectedIndex]
    if (chosen) runSetting(ctx.executeCommand, setOverlay, overlay, chosen.id)
  }
  return true
}
