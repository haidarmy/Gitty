import { useCallback, useRef, useState } from "react"

/** Rule + header + three commits. */
export const GRAPH_MIN_HEIGHT = 5
/** Rows kept above the lower sections: title and commit box take about 8, the rest is for files. */
export const FILES_MIN_HEIGHT = 14

/** Short terminals drop the blank rows between blocks. */
export function isCompactHeight(termHeight: number): boolean {
  return termHeight < 24
}

/** Blank row under the sidebar sections, like the one above its title. */
export function sidebarBottomRows(termHeight: number): number {
  return isCompactHeight(termHeight) ? 0 : 1
}

/** Rows of the bottom bar: its text, plus a blank row above when there is room. */
export function footerRows(termHeight: number): number {
  return isCompactHeight(termHeight) ? 1 : 2
}

export interface GraphResizeApi {
  height: number
  resizing: boolean
  startResize: () => void
  resizeTo: (y: number) => void
  endResize: () => void
}

export function clampGraphHeight(height: number, termHeight: number, reserved = 0): number {
  const max = Math.max(GRAPH_MIN_HEIGHT, termHeight - footerRows(termHeight) - sidebarBottomRows(termHeight) - FILES_MIN_HEIGHT - reserved)
  return Math.max(GRAPH_MIN_HEIGHT, Math.min(max, Math.round(height)))
}

/** Drag the rule above the graph up or down, like the divider between panels in VS Code. */
/** Rows of a collapsed section: its rule and header. */
export const COLLAPSED_HEIGHT = 2

/**
 * `reserved` rows are kept free for other sections under the file list; `below` rows sit between this
 * section and the footer, so the pointer row maps to a height without them.
 */
export function useGraphResize(termHeight: number, reserved = 0, below = 0): GraphResizeApi {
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
      setOverride(clampGraphHeight(termHeight - footerRows(termHeight) - sidebarBottomRows(termHeight) - below - y, termHeight, reserved))
    },
    [below, reserved, termHeight],
  )

  const endResize = useCallback(() => {
    draggingRef.current = false
    setResizing(false)
  }, [])

  const fallback = Math.floor((termHeight - footerRows(termHeight) - sidebarBottomRows(termHeight)) * 0.4)
  return { height: clampGraphHeight(override ?? fallback, termHeight, reserved), resizing, startResize, resizeTo, endResize }
}
