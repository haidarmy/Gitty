import type { DiffSource } from "../../git/types"
import type { Theme } from "../../theme"

export interface StatusHintsProps {
  theme: Theme
  sourceMode: DiffSource["mode"]
  onOpenCommandPalette: () => void
  onOpenStashPicker: () => void
  onQuitStashMode: () => void
  onExit: () => void
}

export function StatusHints({
  theme,
  sourceMode,
  onOpenCommandPalette,
  onOpenStashPicker,
  onQuitStashMode,
  onExit,
}: StatusHintsProps) {
  const inStash = sourceMode === "stash"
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
          if (inStash) onQuitStashMode()
          else onExit()
        }}
      >
        {inStash ? "[q] quit stash" : "[q] quit"}
      </text>
    </box>
  )
}
