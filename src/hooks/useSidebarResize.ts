import { useCallback, useEffect, useRef, useState } from "react"

export const SIDEBAR_MIN_WIDTH = 24
export const SIDEBAR_MAX_WIDTH = 60
/** Keeps enough columns for the diff pane on the right. */
export const DIFF_MIN_WIDTH = 30

export interface SidebarResizeOptions {
  termWidth: number
  visible: boolean
}

export interface SidebarResizeApi {
  width: number
  resizing: boolean
  startResize: () => void
  resizeTo: (x: number) => void
  endResize: () => void
}

function clampWidth(width: number, termWidth: number): number {
  const max = Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, termWidth - DIFF_MIN_WIDTH))
  return Math.max(SIDEBAR_MIN_WIDTH, Math.min(max, Math.round(width)))
}

export function useSidebarResize({ termWidth, visible }: SidebarResizeOptions): SidebarResizeApi {
  const defaultWidth = Math.min(42, Math.max(26, Math.floor(termWidth * 0.28)))
  const [override, setOverride] = useState<number | null>(null)
  const [resizing, setResizing] = useState(false)
  const draggingRef = useRef(false)

  useEffect(() => {
    if (override !== null) setOverride((prev) => (prev === null ? null : clampWidth(prev, termWidth)))
  }, [termWidth, override])

  const startResize = useCallback(() => {
    draggingRef.current = true
    setResizing(true)
  }, [])

  const resizeTo = useCallback(
    (x: number) => {
      if (!draggingRef.current) return
      setOverride(clampWidth(x + 1, termWidth))
    },
    [termWidth],
  )

  const endResize = useCallback(() => {
    draggingRef.current = false
    setResizing(false)
  }, [])

  return {
    width: visible ? clampWidth(override ?? defaultWidth, termWidth) : 0,
    resizing,
    startResize,
    resizeTo,
    endResize,
  }
}
