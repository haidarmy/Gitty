export type ToastVariant = "info" | "success" | "warning" | "error"

export interface ToastItem {
  id: number
  message: string
  variant: ToastVariant
  /** Bold line above the message; errors name what failed here. */
  title?: string
  duration: number
}

export interface ToastState {
  current: ToastItem | null
  queue: ToastItem[]
  /** The pointer is over the toast: its timer stops and new toasts wait their turn. */
  paused: boolean
}

export const TOAST_DURATION = 5000

export const EMPTY_TOASTS: ToastState = { current: null, queue: [], paused: false }

/** A new toast replaces the shown one, unless that one is held (hovered) or others already wait. */
export function pushToast(state: ToastState, item: ToastItem): ToastState {
  if (state.current && (state.paused || state.queue.length > 0)) return { ...state, queue: [...state.queue, item] }
  return { ...state, current: item }
}

/** Close the shown toast and bring in the next waiting one. */
export function nextToast(state: ToastState): ToastState {
  const [next, ...rest] = state.queue
  return { current: next ?? null, queue: rest, paused: next ? state.paused : false }
}

/** The text of a thrown value. */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
