import { useEffect, useRef, type RefObject } from "react"
import type { ScrollBoxRenderable } from "@opentui/core"

const NEAR_END_ROWS = 3

/** Calls `onReachEnd` while the list is scrolled near its bottom or too short to fill its viewport. */
export function useReachEnd(
  scrollRef: RefObject<ScrollBoxRenderable | null>,
  enabled: boolean,
  onReachEnd: () => void,
  intervalMs = 120,
): void {
  const callbackRef = useRef(onReachEnd)
  callbackRef.current = onReachEnd

  useEffect(() => {
    if (!enabled) return
    const timer = setInterval(() => {
      const box = scrollRef.current
      if (!box || box.height <= 0) return
      if (box.scrollTop + box.height >= box.scrollHeight - NEAR_END_ROWS) callbackRef.current()
    }, intervalMs)
    return () => clearInterval(timer)
  }, [enabled, intervalMs, scrollRef])
}
