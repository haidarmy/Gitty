import type { ScrollBoxRenderable } from "@opentui/core"
import { useEffect, useState, type RefObject } from "react"
import type { Theme } from "../../theme"

/** Right-half block: hugs the right edge and reads thinner than a full █. */
const DEFAULT_THUMB = "▐"

export interface ScrollThumb {
  top: number
  size: number
  viewport: number
}

/**
 * Reads the scroll box's geometry on a short interval. OpenTUI reports scroll
 * changes through native scene callbacks that are not exposed as React events,
 * so polling keeps the thumb in sync without reaching into internal state.
 */
export function useScrollThumb(
  scrollRef: RefObject<ScrollBoxRenderable | null>,
  intervalMs = 80,
): ScrollThumb | null {
  const [thumb, setThumb] = useState<ScrollThumb | null>(null)

  useEffect(() => {
    const read = () => {
      const box = scrollRef.current
      if (!box) return
      const viewport = Math.max(1, box.height)
      const total = box.scrollHeight
      if (total <= viewport) {
        setThumb(null)
        return
      }
      const size = Math.max(1, Math.round((viewport / total) * viewport))
      const range = total - viewport
      const progress = range > 0 ? box.scrollTop / range : 0
      const top = Math.max(0, Math.min(viewport - size, Math.round(progress * (viewport - size))))
      setThumb((prev) =>
        prev && prev.top === top && prev.size === size && prev.viewport === viewport
          ? prev
          : { top, size, viewport },
      )
    }
    read()
    const timer = setInterval(read, intervalMs)
    return () => clearInterval(timer)
  }, [scrollRef, intervalMs])

  return thumb
}

export interface ScrollIndicatorProps {
  scrollRef: RefObject<ScrollBoxRenderable | null>
  theme: Theme
  /** Focused pane: one step brighter, still theme-derived. */
  active?: boolean
  thumbChar?: string
}

/**
 * Overlay scrollbar shared by every scrolling surface. Draws a single column on
 * the right edge so panels keep their width, using theme tokens instead of a
 * fixed color and a thin block instead of a full cell.
 */
export function ScrollIndicator({
  scrollRef,
  theme,
  active = false,
  thumbChar = DEFAULT_THUMB,
}: ScrollIndicatorProps) {
  const thumb = useScrollThumb(scrollRef)
  if (!thumb) return null
  return (
    <box
      position="absolute"
      right={0}
      top={0}
      width={1}
      height="100%"
      zIndex={2}
      flexDirection="column"
      flexShrink={0}
    >
      <text fg={active ? theme.borderActive : theme.borderSubtle}>
        {"\n".repeat(thumb.top) + thumbChar.repeat(thumb.size)}
      </text>
    </box>
  )
}
