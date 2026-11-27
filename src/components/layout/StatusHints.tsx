import type { Theme } from "../../theme"

export interface StatusHintsProps {
  theme: Theme
  onOpenCommandPalette: () => void
  onExit: () => void
}

export function StatusHints({ theme, onOpenCommandPalette, onExit }: StatusHintsProps) {
  return (
    <box flexDirection="row" gap={2}>
      <text
        fg={theme.textMuted}
        onMouseDown={(event) => {
          event.stopPropagation()
          onOpenCommandPalette()
        }}
      >
        [?] command
      </text>
      <text fg={theme.textMuted}>[z] zen</text>
      <text
        fg={theme.textMuted}
        onMouseDown={(event) => {
          event.stopPropagation()
          onExit()
        }}
      >
        [q] quit
      </text>
    </box>
  )
}
