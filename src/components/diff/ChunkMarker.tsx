import type { ScrollBoxRenderable } from "@opentui/core"
import { useEffect, useState, type RefObject } from "react"
import type { Theme } from "../../theme"
import type { DiffChunk } from "../../tree/types"
import { ACCENT_BAR } from "../ui/accentBar"

export interface ChunkMarkerProps {
  scrollRef: RefObject<ScrollBoxRenderable | null>
  chunk: DiffChunk
  theme: Theme
}

/** Scroll position and viewport height, read on a short interval like the scrollbar. */
function useViewport(scrollRef: RefObject<ScrollBoxRenderable | null>, intervalMs = 60) {
  const [view, setView] = useState({ top: 0, height: 0 })
  useEffect(() => {
    const read = () => {
      const box = scrollRef.current
      if (!box) return
      setView((prev) =>
        prev.top === box.scrollTop && prev.height === box.height ? prev : { top: box.scrollTop, height: box.height },
      )
    }
    read()
    const timer = setInterval(read, intervalMs)
    return () => clearInterval(timer)
  }, [scrollRef, intervalMs])
  return view
}

/** An accent bar in the left margin beside the rows of the focused chunk, so stepping is visible without scrolling. */
export function ChunkMarker({ scrollRef, chunk, theme }: ChunkMarkerProps) {
  const { top, height } = useViewport(scrollRef)
  const first = Math.max(chunk.startRow, top)
  const last = Math.min(chunk.endRow, top + height - 1)
  if (last < first) return null

  return (
    <box position="absolute" left={0} top={first - top} width={1} height={last - first + 1} zIndex={1}>
      <text selectable={false} wrapMode="none" fg={theme.primary}>
        {Array.from({ length: last - first + 1 }, () => ACCENT_BAR).join("\n")}
      </text>
    </box>
  )
}
