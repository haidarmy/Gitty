import { useEffect, useState } from "react"
import type { Theme } from "../../theme"
import { SPINNER_FRAMES } from "../../uiIcons"

export interface LoadingLabelProps {
  active: boolean
  nerdIcons: boolean
  theme: Theme
}

/** " loading…" after a title while it loads, led by a spinning glyph when Nerd icons are on. */
export function LoadingLabel({ active, nerdIcons, theme }: LoadingLabelProps) {
  const [frame, setFrame] = useState(0)
  const spinning = active && nerdIcons

  useEffect(() => {
    if (!spinning) return
    const timer = setInterval(() => setFrame((current) => (current + 1) % SPINNER_FRAMES.length), 100)
    return () => clearInterval(timer)
  }, [spinning])

  if (!active) return null
  return <span fg={theme.textMuted}>{spinning ? ` ${SPINNER_FRAMES[frame]} loading…` : " loading…"}</span>
}
