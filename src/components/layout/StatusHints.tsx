import type { DiffSource } from "../../git/types"
import type { Theme } from "../../theme"

export interface StatusHintsProps {
  theme: Theme
  sourceMode: DiffSource["mode"]
  historyFocused: boolean
  onOpenCommandPalette: () => void
  onOpenStashPicker: () => void
  onQuitStashMode: () => void
  onExit: () => void
}

export function StatusHints({
  theme,
  sourceMode,
  historyFocused,
  onOpenCommandPalette,
  onOpenStashPicker,
  onQuitStashMode,
  onExit,
}: StatusHintsProps) {
  const inSubview = sourceMode !== "working"
  if (historyFocused) {
    return (
      <text selectable={false} wrapMode="none" fg={theme.textMuted}>
        [Enter]view [w]compare [d]checkout [p]pick [h]hash [m]msg [/]find
      </text>
    )
  }
  return (
    <box flexDirection="row" gap={2}>
      <text
        selectable={false}
        fg={theme.textMuted}
        onMouseDown={(event) => {
          event.stopPropagation()
          onOpenCommandPalette()
        }}
      >
        [?] command
      </text>
      <text
        selectable={false}
        fg={theme.textMuted}
        onMouseDown={(event) => {
          event.stopPropagation()
          onOpenStashPicker()
        }}
      >
        [z] stashes
      </text>
      <text
        selectable={false}
        fg={theme.textMuted}
        onMouseDown={(event) => {
          event.stopPropagation()
          if (inSubview) onQuitStashMode()
          else onExit()
        }}
      >
        {sourceMode === "stash" ? "[q] quit stash" : inSubview ? "[q] working tree" : "[q] quit"}
      </text>
    </box>
  )
}
