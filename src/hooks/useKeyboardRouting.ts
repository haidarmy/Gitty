import { useKeyboard } from "@opentui/react"
import { handleCommitHistoryKey } from "../keyboard/commitGraph"
import { handleStashPanelKey } from "../keyboard/stash"
import { handleInputModeKey, handleOverlayKey } from "../keyboard/overlays"
import { handleNormalKey } from "../keyboard/normal"
import type { KeyboardContext } from "../keyboard/types"

export function useKeyboardRouting(ctx: KeyboardContext): void {
  useKeyboard((key) => {
    if (key.ctrl && key.name === "c") {
      key.preventDefault()
      ctx.onExit()
      return
    }

    if (handleOverlayKey(ctx, key)) return
    if (handleInputModeKey(ctx, key)) return
    if (handleCommitHistoryKey(ctx, key)) return
    if (handleStashPanelKey(ctx, key)) return
    handleNormalKey(ctx, key)
  })
}
