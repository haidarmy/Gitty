import type { BoxRenderable, MouseEvent, ScrollBoxRenderable } from "@opentui/core"
import { useCallback, useEffect, useRef, useState, type RefObject } from "react"
import type { Theme } from "../../theme"

/** Right-half block: hugs the right edge and reads thinner than a full █. */
const DEFAULT_THUMB = "▐"

export interface ScrollThumb {
  top: number
  size: number
  viewport: number
}

function computeThumb(box: ScrollBoxRenderable | null): ScrollThumb | null {
  if (!box) return null
  const viewport = Math.max(1, box.height)
  const total = box.scrollHeight
  if (total <= viewport) return null
  const size = Math.max(1, Math.round((viewport / total) * viewport))
  const range = total - viewport
  const progress = range > 0 ? box.scrollTop / range : 0
  const top = Math.max(0, Math.min(viewport - size, Math.round(progress * (viewport - size))))
  return { top, size, viewport }
}

/**
 * Reads the scroll box's geometry on a short interval and exposes an immediate
 * sync callback so thumb drags repaint without waiting for the next poll tick.
 */
export function useScrollThumb(
  scrollRef: RefObject<ScrollBoxRenderable | null>,
  intervalMs = 80,
): { thumb: ScrollThumb | null; sync: () => void } {
  const [thumb, setThumb] = useState<ScrollThumb | null>(null)

  const sync = useCallback(() => {
    const next = computeThumb(scrollRef.current)
    setThumb((prev) =>
      prev && next && prev.top === next.top && prev.size === next.size && prev.viewport === next.viewport
        ? prev
        : prev === null && next === null
          ? prev
          : next,
    )
  }, [scrollRef])

  useEffect(() => {
    sync()
    const timer = setInterval(sync, intervalMs)
    return () => clearInterval(timer)
  }, [sync, intervalMs])

  return { thumb, sync }
}

export interface ScrollIndicatorProps {
  scrollRef: RefObject<ScrollBoxRenderable | null>
  theme: Theme
  /** Focused pane: one step brighter, still theme-derived. */
  active?: boolean
  thumbChar?: string
}

/**
 * Overlay scrollbar shared by every scrolling surface. Non-selectable so
 * horizontal drags never trigger text selection, and vertically draggable.
 */
export function ScrollIndicator({
  scrollRef,
  theme,
  active = false,
  thumbChar = DEFAULT_THUMB,
}: ScrollIndicatorProps) {
  const { thumb, sync } = useScrollThumb(scrollRef)
  const trackRef = useRef<BoxRenderable | null>(null)
  const dragOffsetRef = useRef<number | null>(null)
  const [dragging, setDragging] = useState(false)

  const applyDrag = (pointerY: number) => {
    const box = scrollRef.current
    const offset = dragOffsetRef.current
    if (!box || offset === null) return
    const viewport = Math.max(1, box.height)
    const total = box.scrollHeight
    const range = total - viewport
    if (range <= 0) return
    const size = Math.max(1, Math.round((viewport / total) * viewport))
    const span = Math.max(1, viewport - size)
    const localY = pointerY - (trackRef.current?.y ?? box.y)
    const nextTop = Math.max(0, Math.min(span, localY - offset))
    box.scrollTo(Math.round((nextTop / span) * range))
    sync()
  }

  const handleDown = (event: MouseEvent) => {
    if (event.button !== 0 || !thumb) return
    event.preventDefault()
    const box = scrollRef.current
    if (!box) return
    const localY = event.y - (trackRef.current?.y ?? box.y)
    const inThumb = localY >= thumb.top && localY < thumb.top + thumb.size
    if (!inThumb) {
      const range = Math.max(0, box.scrollHeight - thumb.viewport)
      const span = Math.max(1, thumb.viewport - thumb.size)
      const targetTop = Math.max(0, Math.min(span, localY - Math.floor(thumb.size / 2)))
      box.scrollTo(Math.round((targetTop / span) * range))
      sync()
    }
    const updated = computeThumb(box) ?? thumb
    dragOffsetRef.current = Math.max(0, Math.min(updated.size - 1, localY - updated.top))
    setDragging(true)
  }

  const endDrag = () => {
    if (dragOffsetRef.current === null) return
    dragOffsetRef.current = null
    setDragging(false)
  }

  if (!thumb) return null
  const fg = dragging ? theme.border : active ? theme.borderSubtle : theme.backgroundActive

  return (
    <box
      ref={trackRef}
      position="absolute"
      right={0}
      top={0}
      width={1}
      height="100%"
      zIndex={2}
      flexDirection="column"
      flexShrink={0}
      onMouseDown={handleDown}
      onMouseDrag={(event) => {
        if (dragOffsetRef.current === null) return
        applyDrag(event.y)
      }}
      onMouseUp={endDrag}
      onMouseDragEnd={endDrag}
    >
      <text selectable={false} fg={fg}>
        {"\n".repeat(thumb.top) + thumbChar.repeat(thumb.size)}
      </text>
    </box>
  )
}
