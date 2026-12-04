import type { MouseEvent } from "@opentui/core"
import { useEffect, useRef, useState, type ReactNode } from "react"
import type { Theme } from "../../theme"

export interface TextButtonProps {
  theme: Theme
  /** Resting color; hovering always brightens to the main text color. */
  fg?: string
  bold?: boolean
  disabled?: boolean
  onPress?: (event: MouseEvent) => void
  /** Called as the pointer enters and leaves. */
  onHover?: (hovered: boolean) => void
  children: ReactNode
}

/** A clickable word. Presses bubble unless the caller stops them, so panes still take focus. */
export function TextButton({ theme, fg, bold = false, disabled = false, onPress, onHover, children }: TextButtonProps) {
  const [hover, setHover] = useState(false)
  const leaveRef = useRef<(() => void) | undefined>(undefined)
  leaveRef.current = hover && onHover ? () => onHover(false) : undefined
  // A button removed under the pointer never gets its mouse-out.
  useEffect(() => () => leaveRef.current?.(), [])
  const rest = fg ?? theme.textMuted
  const color = disabled ? theme.borderSubtle : hover ? theme.text : rest
  return (
    <text
      selectable={false}
      wrapMode="none"
      flexShrink={0}
      fg={color}
      onMouseOver={(event) => {
        if (event.isDragging) return
        setHover(true)
        onHover?.(true)
      }}
      onMouseOut={() => {
        setHover(false)
        onHover?.(false)
      }}
      onMouseDown={(event) => {
        if (!disabled) onPress?.(event)
      }}
    >
      {bold ? <b>{children}</b> : children}
    </text>
  )
}
