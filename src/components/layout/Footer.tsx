import type { DiffSource } from "../../git/types"
import type { FocusPane } from "../../keyboard/types"
import type { Theme } from "../../theme"
import { StatusHints } from "./StatusHints"

export interface FooterProps {
  theme: Theme
  sourceMode: DiffSource["mode"]
  toast: { text: string; kind: "info" | "error" } | null
  focusPane: FocusPane
  onOpenCommandPalette: () => void
  onOpenStashPicker: () => void
  onQuitStashMode: () => void
  onExit: () => void
}

export function Footer({
  theme,
  sourceMode,
  toast,
  focusPane,
  onOpenCommandPalette,
  onOpenStashPicker,
  onQuitStashMode,
  onExit,
}: FooterProps) {
  return (
    <box
      height={1}
      flexShrink={0}
      flexDirection="row"
      justifyContent="space-between"
      paddingLeft={1}
      paddingRight={1}
      backgroundColor={theme.backgroundPanel}
    >
      {toast ? (
        <text selectable={false} fg={toast.kind === "error" ? theme.error : theme.info}>
          <b>{toast.text}</b>
        </text>
      ) : (
        <StatusHints
          theme={theme}
          sourceMode={sourceMode}
          focusedPanel={focusPane === "history" || focusPane === "stashes" ? focusPane : null}
          onOpenCommandPalette={onOpenCommandPalette}
          onOpenStashPicker={onOpenStashPicker}
          onQuitStashMode={onQuitStashMode}
          onExit={onExit}
        />
      )}

      <text selectable={false} fg={theme.primary}>
        <b>{focusPane === "history" ? "GRAPH" : focusPane.toUpperCase()}</b>
      </text>
    </box>
  )
}
