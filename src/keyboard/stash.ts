import type { KeyEvent, KeyboardContext } from "./types"

export function handleStashOverlayKey(ctx: KeyboardContext, key: KeyEvent): boolean {
  const { overlay, setOverlay } = ctx

  if (overlay?.kind === "stash-picker") {
    if (key.name === "escape") {
      key.preventDefault()
      setOverlay(null)
      return true
    }
    if (key.name === "up") {
      key.preventDefault()
      ctx.stashes.setStashSelectedIndex((idx) => Math.max(0, idx - 1))
      return true
    }
    if (key.name === "down") {
      key.preventDefault()
      ctx.stashes.setStashSelectedIndex((idx) =>
        Math.min(Math.max(0, ctx.stashes.stashRows.length - 1), idx + 1),
      )
      return true
    }
    if (key.name === "return" || key.name === "enter") {
      key.preventDefault()
      const row = ctx.stashes.stashRows[ctx.stashes.stashSelectedIndex]
      if (row?.kind === "stash") ctx.stashes.openStashActions(row.stash)
      else if (row?.kind === "dir") ctx.stashes.toggleStashDir(row.stash.oid, row.dirPath)
      else if (row?.kind === "file") ctx.stashes.openStashFile(row.stash, row.entry)
      return true
    }

    const idx = ctx.stashes.stashSelectedIndex
    const row = ctx.stashes.stashRows[idx]
    const allowArrowNav = ctx.stashes.stashQuery.length === 0

    if (key.name === "tab" && row) {
      key.preventDefault()
      if (row.kind === "stash") void ctx.stashes.toggleStashExpanded(row.stash)
      else if (row.kind === "dir") ctx.stashes.toggleStashDir(row.stash.oid, row.dirPath)
      else {
        const parentIdx = ctx.stashes.stashRows.findIndex((r) => r.id === row.parentId)
        if (parentIdx >= 0) ctx.stashes.setStashSelectedIndex(parentIdx)
      }
      return true
    }

    if (key.name === "right" && allowArrowNav && row) {
      key.preventDefault()
      if (row.kind === "stash") {
        if (!row.expanded) void ctx.stashes.toggleStashExpanded(row.stash)
        else {
          const next = ctx.stashes.stashRows[idx + 1]
          if (next && next.stash.oid === row.stash.oid) ctx.stashes.setStashSelectedIndex(idx + 1)
        }
      } else if (row.kind === "dir") {
        if (row.collapsed) ctx.stashes.toggleStashDir(row.stash.oid, row.dirPath)
        else {
          const next = ctx.stashes.stashRows[idx + 1]
          if (next && "parentId" in next && next.parentId === row.id) {
            ctx.stashes.setStashSelectedIndex(idx + 1)
          }
        }
      }
      return true
    }

    if (key.name === "left" && allowArrowNav && row) {
      key.preventDefault()
      if (row.kind === "stash") {
        if (row.expanded) void ctx.stashes.toggleStashExpanded(row.stash)
      } else if (row.kind === "dir" && !row.collapsed) {
        ctx.stashes.toggleStashDir(row.stash.oid, row.dirPath)
      } else {
        const parentIdx = ctx.stashes.stashRows.findIndex((r) => r.id === row.parentId)
        if (parentIdx >= 0) ctx.stashes.setStashSelectedIndex(parentIdx)
      }
      return true
    }

    return true
  }

  if (overlay?.kind === "stash-actions") {
    if (key.name === "escape") {
      key.preventDefault()
      setOverlay({ kind: "stash-picker" })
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
      setOverlay({ kind: "stash-actions", stash: overlay.stash })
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
      setOverlay({ kind: "stash-actions", stash: overlay.stash })
    }
    return true
  }

  return false
}
