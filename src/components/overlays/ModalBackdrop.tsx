import { RGBA } from "@opentui/core"
import { useMemo } from "react"
import type { Theme } from "../../theme"

const BACKDROP_ALPHA = 0.6

export interface ModalBackdropProps {
  theme: Theme
  termWidth: number
  termHeight: number
  /** Dialogs and menus dim the screen behind them. */
  dim?: boolean
  onClose: () => void
}

export function ModalBackdrop({ theme, termWidth, termHeight, dim = true, onClose }: ModalBackdropProps) {
  const backdrop = useMemo(() => {
    const color = RGBA.fromHex(theme.background)
    color.a = BACKDROP_ALPHA
    return color
  }, [theme.background])
  return (
    <box
      position="absolute"
      left={0}
      top={0}
      width={termWidth}
      height={termHeight}
      zIndex={19}
      backgroundColor={dim ? backdrop : undefined}
      onMouseDown={(event) => {
        event.stopPropagation()
        onClose()
      }}
    />
  )
}
