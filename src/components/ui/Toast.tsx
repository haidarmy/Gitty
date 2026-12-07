import type { BorderCharacters } from "@opentui/core"
import { useState } from "react"
import type { Theme } from "../../theme"
import type { ToastItem, ToastVariant } from "../../tree/toast"

/** A thin bar on each side, in the variant's color. */
const SIDE_BORDER_CHARS: BorderCharacters = {
  topLeft: "", topRight: "", bottomLeft: "", bottomRight: "", horizontal: " ", vertical: "┃",
  topT: "", bottomT: "", leftT: "", rightT: "", cross: "",
}

const VARIANT_COLOR: Record<ToastVariant, (theme: Theme) => string> = {
  info: (theme) => theme.info,
  success: (theme) => theme.success,
  warning: (theme) => theme.warning,
  error: (theme) => theme.error,
}

export interface ToastProps {
  toast: ToastItem
  /** Toasts waiting behind this one. */
  pending: number
  theme: Theme
  termWidth: number
  onHover: (hovered: boolean) => void
  onDismiss: () => void
}

/** The floating notice in the top-right corner, above dialogs so actions run from them still report; a click closes it. */
export function Toast({ toast, pending, theme, termWidth, onHover, onDismiss }: ToastProps) {
  const [hovered, setHovered] = useState(false)
  const hover = (value: boolean) => {
    setHovered(value)
    onHover(value)
  }
  const close = (
    <text selectable={false} flexShrink={0} marginLeft={2} wrapMode="none" fg={hovered ? theme.primary : theme.textMuted}>
      x
    </text>
  )

  return (
    <box
      position="absolute"
      zIndex={30}
      // Below the file header, so its arrows stay clickable.
      top={2}
      right={2}
      maxWidth={Math.max(20, Math.min(60, termWidth - 6))}
      border={["left", "right"]}
      customBorderChars={SIDE_BORDER_CHARS}
      borderColor={VARIANT_COLOR[toast.variant](theme)}
      onMouseOver={() => hover(true)}
      onMouseOut={() => hover(false)}
      onMouseDown={(event) => event.stopPropagation()}
      onMouseUp={(event) => {
        event.stopPropagation()
        hover(false)
        onDismiss()
      }}
    >
      <box flexDirection="column" paddingLeft={2} paddingRight={2} paddingTop={1} paddingBottom={1} backgroundColor={theme.backgroundElement}>
        {toast.title ? (
          <box flexDirection="row" marginBottom={1}>
            <text selectable={false} flexGrow={1} wrapMode="word" fg={theme.text}><b>{toast.title}</b></text>
            {close}
          </box>
        ) : null}
        <box flexDirection="row">
          <text selectable={false} flexGrow={1} flexShrink={1} wrapMode="word" fg={theme.text}>{toast.message}</text>
          {toast.title ? null : close}
        </box>
        {pending > 0 ? <text selectable={false} marginTop={1} fg={theme.textMuted}>{`+${pending} more`}</text> : null}
      </box>
    </box>
  )
}
