import { useState } from "react"
import type { Theme } from "../../theme"

export interface KeyHintProps {
  theme: Theme
  keyName: string
  label: string
  /** Color of the key; defaults to the main text color. */
  fg?: string
  onPress?: () => void
}

/** A bright key followed by what it does; the whole hint is clickable. */
export function KeyHint({ theme, keyName, label, fg, onPress }: KeyHintProps) {
  const [hover, setHover] = useState(false)
  return (
    <text
      selectable={false}
      wrapMode="none"
      flexShrink={0}
      fg={hover && onPress ? theme.text : theme.textMuted}
      onMouseOver={(event) => {
        if (!event.isDragging) setHover(true)
      }}
      onMouseOut={() => setHover(false)}
      onMouseDown={(event) => {
        if (!onPress) return
        event.stopPropagation()
        onPress()
      }}
    >
      <span fg={fg ?? theme.text}>{keyName}</span>
      {label ? ` ${label}` : ""}
    </text>
  )
}
