import type { Theme } from "../../theme"
import { StatusHints } from "./StatusHints"

export interface FooterProps {
  theme: Theme
  toast: { text: string; kind: "info" | "error" } | null
  focusPane: "sidebar" | "diff"
  onOpenCommandPalette: () => void
  onExit: () => void
}

export function Footer({ theme, toast, focusPane, onOpenCommandPalette, onExit }: FooterProps) {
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
          onOpenCommandPalette={onOpenCommandPalette}
          onExit={onExit}
        />
      )}

      <text selectable={false} fg={theme.primary}>
        <b>{focusPane === "sidebar" ? "SIDEBAR" : "DIFF"}</b>
      </text>
    </box>
  )
}
