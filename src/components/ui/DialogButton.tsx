import { useState } from "react"
import type { Theme } from "../../theme"

export interface DialogButtonProps {
  theme: Theme
  label: string
  /** The highlighted button is the one Enter presses: it gets a filled block. */
  active: boolean
  onPress: () => void
}

/** A dialog action: plain word, filled with color while highlighted, as in opencode. */
export function DialogButton({ theme, label, active, onPress }: DialogButtonProps) {
  const [hover, setHover] = useState(false)
  const bg = active ? theme.primary : undefined
  const fg = active ? theme.backgroundPanel : hover ? theme.text : theme.textMuted
  return (
    <box
      height={1}
      flexShrink={0}
      paddingLeft={1}
      paddingRight={1}
      backgroundColor={bg}
      onMouseOver={(event) => {
        if (!event.isDragging) setHover(true)
      }}
      onMouseOut={() => setHover(false)}
      onMouseDown={(event) => {
        event.stopPropagation()
        onPress()
      }}
    >
      <text selectable={false} wrapMode="none" fg={fg} bg={bg}>{label}</text>
    </box>
  )
}
