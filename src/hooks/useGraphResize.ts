import { useCallback, useRef, useState } from "react"

/** Rule + header + three commits. */
export const GRAPH_MIN_HEIGHT = 5
/** Rows the file list keeps above the graph. */
export const FILES_MIN_HEIGHT = 8
/** Rows used by the top bar and the footer. */
const CHROME_ROWS = 2

export interface GraphResizeApi {
  height: number
  resizing: boolean
  startResize: () => void
  resizeTo: (y: number) => void
  endResize: () => void
}

export function clampGraphHeight(height: number, termHeight: number): number {
  const max = Math.max(GRAPH_MIN_HEIGHT, termHeight - CHROME_ROWS - FILES_MIN_HEIGHT)
  return Math.max(GRAPH_MIN_HEIGHT, Math.min(max, Math.round(height)))
}

/** Drag the rule above the graph up or down, like the divider between panels in VS Code. */
export function useGraphResize(termHeight: number): GraphResizeApi {
  const [override, setOverride] = useState<number | null>(null)
  const [resizing, setResizing] = useState(false)
  const draggingRef = useRef(false)

  const startResize = useCallback(() => {
    draggingRef.current = true
    setResizing(true)
  }, [])

  const resizeTo = useCallback(
    (y: number) => {
      if (!draggingRef.current) return
      // The pointer row becomes the rule, so the graph spans from there down to the footer row.
      setOverride(clampGraphHeight(termHeight - 1 - y, termHeight))
    },
    [termHeight],
  )

  const endResize = useCallback(() => {
    draggingRef.current = false
    setResizing(false)
  }, [])

  const fallback = Math.floor((termHeight - CHROME_ROWS) * 0.4)
  return { height: clampGraphHeight(override ?? fallback, termHeight), resizing, startResize, resizeTo, endResize }
}
