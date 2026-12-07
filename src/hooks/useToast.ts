import { useCallback, useEffect, useRef, useState } from "react"
import { EMPTY_TOASTS, nextToast, pushToast, TOAST_DURATION, type ToastState } from "../tree/toast"
import type { ShowToast } from "./types"

export interface ToastApi {
  toasts: ToastState
  showToast: ShowToast
  dismiss: () => void
  /** Hovering holds the toast: its time stops running until the pointer leaves. */
  setHovered: (hovered: boolean) => void
}

export function useToast(): ToastApi {
  const [toasts, setToasts] = useState<ToastState>(EMPTY_TOASTS)
  const nextIdRef = useRef(0)
  const shownIdRef = useRef<number | null>(null)
  const remainingRef = useRef(0)

  const showToast = useCallback<ShowToast>((message, variant = "info", title) => {
    nextIdRef.current += 1
    const item = { id: nextIdRef.current, message, variant, title, duration: TOAST_DURATION }
    setToasts((state) => pushToast(state, item))
  }, [])

  const dismiss = useCallback(() => setToasts(nextToast), [])

  const setHovered = useCallback((hovered: boolean) => {
    setToasts((state) => (state.current && state.paused !== hovered ? { ...state, paused: hovered } : state))
  }, [])

  // Each toast gets its full time once, then only what is left after a hover.
  useEffect(() => {
    const current = toasts.current
    if (!current) return
    if (shownIdRef.current !== current.id) {
      shownIdRef.current = current.id
      remainingRef.current = current.duration
    }
    if (toasts.paused) return
    const startedAt = Date.now()
    const timer = setTimeout(dismiss, remainingRef.current)
    return () => {
      clearTimeout(timer)
      remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAt))
    }
  }, [toasts.current, toasts.paused, dismiss])

  return { toasts, showToast, dismiss, setHovered }
}
