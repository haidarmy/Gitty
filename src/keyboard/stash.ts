import type { StashActionId } from "../hooks/useStashes"
import { isPlain, type KeyEvent, type KeyboardContext } from "./types"

const PAGE_STEP = 10
const DIRECT_ACTIONS: Record<string, StashActionId> = { a: "apply", p: "pop", r: "rename", d: "drop" }

function isEnter(key: KeyEvent): boolean {
  return key.name === "return" || key.name === "enter"
}

/** List keys shared by the sidebar section and the modal. `inModal` also enables Tab for expanding. */
function handleStashListKey(ctx: KeyboardContext, key: KeyEvent, inModal: boolean): boolean {
  const stashes = ctx.stashes
  const rows = stashes.stashRows
  const idx = stashes.stashSelectedIndex
  const row = rows[idx]
  const move = (to: number) => stashes.setStashSelectedIndex(Math.max(0, Math.min(rows.length - 1, to)))

  if (stashes.searchFocused && (key.name === "escape" || isEnter(key))) {
    key.preventDefault()
    if (key.name === "escape") stashes.setStashQuery("")
    stashes.setSearchFocused(false)
    return true
  }
  if (key.name === "up" || key.name === "down" || key.name === "pageup" || key.name === "pagedown") {
    key.preventDefault()
    const step = key.name.startsWith("page") ? PAGE_STEP : 1
    move(idx + (key.name.endsWith("up") ? -step : step))
    return true
  }
  if (stashes.searchFocused) return true

  if (key.name === "escape") {
    key.preventDefault()
    if (inModal) stashes.closeStashes()
    else ctx.setFocusPane("sidebar")
    return true
  }
  if (isPlain(key, "z")) {
    key.preventDefault()
    stashes.closeStashes()
    return true
  }
  if (isPlain(key, "j") || isPlain(key, "k")) {
    move(idx + (isPlain(key, "j") ? 1 : -1))
    return true
  }
  if (key.sequence === "/" && !key.ctrl && !key.meta) {
    key.preventDefault()
    stashes.setSearchFocused(true)
    return true
  }
  if (isEnter(key)) {
    key.preventDefault()
    if (row?.kind === "stash") void stashes.runStashAction(row.stash, "open")
    else if (row?.kind === "dir") stashes.toggleStashDir(row.stash.oid, row.dirPath)
    else if (row?.kind === "file") stashes.openStashFile(row.stash, row.entry)
    return true
  }
  if (key.name === "tab" && inModal && row) {
    key.preventDefault()
    if (row.kind === "stash") void stashes.toggleStashExpanded(row.stash)
    else if (row.kind === "dir") stashes.toggleStashDir(row.stash.oid, row.dirPath)
    else move(rows.findIndex((r) => r.id === row.parentId))
    return true
  }

  const action = Object.keys(DIRECT_ACTIONS).find((letter) => isPlain(key, letter))
  if (action) {
    key.preventDefault()
    if (row) void stashes.runStashAction(row.stash, DIRECT_ACTIONS[action]!)
    return true
  }

  const arrows = stashes.stashQuery.length === 0
  if ((key.name === "right" || isPlain(key, "l")) && arrows && row) {
    key.preventDefault()
    const next = rows[idx + 1]
    if (row.kind === "stash") {
      if (!row.expanded) void stashes.toggleStashExpanded(row.stash)
      else if (next && next.stash.oid === row.stash.oid) move(idx + 1)
    } else if (row.kind === "dir") {
      if (row.collapsed) stashes.toggleStashDir(row.stash.oid, row.dirPath)
      else if (next && "parentId" in next && next.parentId === row.id) move(idx + 1)
    } else if (!inModal) {
      ctx.setFocusPane("diff")
    }
    return true
  }
  if ((key.name === "left" || isPlain(key, "h")) && arrows && row) {
    key.preventDefault()
    if (row.kind === "stash") {
      if (row.expanded) void stashes.toggleStashExpanded(row.stash)
    } else if (row.kind === "dir" && !row.collapsed) {
      stashes.toggleStashDir(row.stash.oid, row.dirPath)
    } else {
      move(rows.findIndex((r) => r.id === row.parentId))
    }
    return true
  }
  return false
}

/** Sidebar stash section: its keys apply only while it has focus. */
export function handleStashPanelKey(ctx: KeyboardContext, key: KeyEvent): boolean {
  if (!ctx.stashes.panelOpen || ctx.focusPane !== "stashes" || !ctx.sidebarVisible || ctx.overlay) return false
  return handleStashListKey(ctx, key, false)
}

export function handleStashOverlayKey(ctx: KeyboardContext, key: KeyEvent): boolean {
  const { overlay } = ctx

  if (overlay?.kind === "stash-picker") {
    handleStashListKey(ctx, key, true)
    return true
  }

  if (overlay?.kind === "stash-actions") {
    if (key.name === "escape") {
      key.preventDefault()
      ctx.stashes.backToStashes()
      return true
    }
    if (key.name === "up") {
      key.preventDefault()
      ctx.stashes.setActionSelectedIndex((idx) => Math.max(0, idx - 1))
      return true
    }
    if (key.name === "down") {
      key.preventDefault()
      ctx.stashes.setActionSelectedIndex((idx) =>
        Math.min(Math.max(0, ctx.stashes.filteredActions.length - 1), idx + 1),
      )
      return true
    }
    if (key.name === "return" || key.name === "enter") {
      key.preventDefault()
      const chosen = ctx.stashes.filteredActions[ctx.stashes.actionSelectedIndex]
      if (chosen) void ctx.stashes.runStashAction(overlay.stash, chosen.id)
      return true
    }
    return true
  }

  if (overlay?.kind === "stash-rename") {
    if (key.name === "escape") {
      key.preventDefault()
      ctx.stashes.backToStashes()
      return true
    }
    if (key.name === "return" || key.name === "enter") {
      key.preventDefault()
      void ctx.stashes.submitRename()
      return true
    }
    return true
  }

  if (overlay?.kind === "stash-drop") {
    key.preventDefault()
    if (key.name === "y" || key.name === "return" || key.name === "enter") {
      void ctx.stashes.confirmDrop()
    } else if (key.name === "n" || key.name === "escape") {
      ctx.stashes.backToStashes()
    }
    return true
  }

  return false
}
