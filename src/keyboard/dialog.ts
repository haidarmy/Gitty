import type { DialogChoice } from "../hooks/types"
import type { KeyEvent } from "./types"

/**
 * Keys of a yes/no dialog. Left/right/tab move the highlighted button, Enter presses it,
 * `y` and `n` / Esc answer directly.
 */
export function handleDialogKey(
  key: KeyEvent,
  choice: DialogChoice | undefined,
  setChoice: (choice: DialogChoice) => void,
  onConfirm: () => void,
  onCancel: () => void,
): void {
  key.preventDefault()
  const current = choice ?? "confirm"
  if (key.name === "left" || key.name === "h") setChoice("cancel")
  else if (key.name === "right" || key.name === "l") setChoice("confirm")
  else if (key.name === "tab") setChoice(current === "confirm" ? "cancel" : "confirm")
  else if (key.name === "y") onConfirm()
  else if (key.name === "n" || key.name === "escape") onCancel()
  else if (key.name === "return" || key.name === "enter") (current === "confirm" ? onConfirm : onCancel)()
}
