import { expect, test } from "bun:test"
import { EMPTY_TOASTS, nextToast, pushToast, type ToastItem } from "../src/tree/toast"

const item = (id: number): ToastItem => ({ id, message: `toast ${id}`, variant: "info", duration: 5000 })

test("a new toast replaces the shown one", () => {
  const state = pushToast(pushToast(EMPTY_TOASTS, item(1)), item(2))
  expect(state.current?.id).toBe(2)
  expect(state.queue).toEqual([])
})

test("while hovered, new toasts wait and come in order", () => {
  const held = { ...pushToast(EMPTY_TOASTS, item(1)), paused: true }
  const state = pushToast(pushToast(held, item(2)), item(3))
  expect(state.current?.id).toBe(1)
  expect(state.queue.map((t) => t.id)).toEqual([2, 3])
  const next = nextToast(state)
  expect(next.current?.id).toBe(2)
  expect(next.queue.map((t) => t.id)).toEqual([3])
})

test("closing the last toast clears the hold", () => {
  const held = { ...pushToast(EMPTY_TOASTS, item(1)), paused: true }
  expect(nextToast(held)).toEqual(EMPTY_TOASTS)
})
