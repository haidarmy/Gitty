import type { MouseEvent } from "@opentui/core"
import { useState, type ReactNode } from "react"
import type { Theme } from "../../theme"

export interface TextButtonProps {
  theme: Theme
  /** Resting color; hovering always brightens to the main text color. */
  fg?: string
  bold?: boolean
  disabled?: boolean
  onPress?: (event: MouseEvent) => void
  children: ReactNode
}

/** A clickable word. Presses bubble unless the caller stops them, so panes still take focus. */
export function TextButton({ theme, fg, bold = false, disabled = false, onPress, children }: TextButtonProps) {
  const [hover, setHover] = useState(false)
  const rest = fg ?? theme.textMuted
  const color = disabled ? theme.borderSubtle : hover ? theme.text : rest
  return (
    <text
      selectable={false}
      wrapMode="none"
      flexShrink={0}
      fg={color}
      onMouseOver={(event) => {
        if (!event.isDragging) setHover(true)
      }}
      onMouseOut={() => setHover(false)}
      onMouseDown={(event) => {
        if (!disabled) onPress?.(event)
      }}
    >
      {bold ? <b>{children}</b> : children}
    </text>
  )
}
