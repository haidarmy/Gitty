import { handleConflictKey } from "./conflicts"
import { isPlain, isShift, nextFocusPane, openPanels, type KeyEvent, type KeyboardContext } from "./types"

export function handleNormalKey(ctx: KeyboardContext, key: KeyEvent): boolean {
  if (key.ctrl && key.name.toLowerCase() === "g") {
    key.preventDefault()
    ctx.commitGraph.toggleCommitGraph()
    return true
  }
  if (
    key.name.toLowerCase() === "z" &&
    !key.shift &&
    (Boolean(key.super) || key.meta || key.ctrl)
  ) {
    key.preventDefault()
    void ctx.handleUndoChunk()
    return true
  }

  if (isPlain(key, "q")) {
    if (ctx.source.mode !== "working") ctx.stashes.quitStashMode()
    else ctx.onExit()
    return true
  }

  if (key.name === "escape" && ctx.focusPane === "sidebar" && ctx.source.mode !== "working") {
    key.preventDefault()
    ctx.stashes.quitStashMode()
    return true
  }

  if (key.sequence === "?" || (key.name === "/" && key.shift)) {
    ctx.openCommandPalette()
    return true
  }

  if (isPlain(key, "z")) {
    void ctx.stashes.openStashPicker()
    return true
  }

  if (isPlain(key, "t")) {
    ctx.toggleThemeMode()
    return true
  }

  if (isPlain(key, "p")) {
    ctx.openThemePicker()
    return true
  }

  if (isPlain(key, "i")) {
    ctx.toggleNerdIcons()
    return true
  }

  if (isShift(key, "t")) {
    ctx.toggleViewMode()
    return true
  }

  if (isPlain(key, "b")) {
    ctx.toggleSidebar()
    return true
  }

  if (handleConflictKey(ctx, key)) {
    return true
  }

  if (isPlain(key, "v")) {
    ctx.toggleDiffView()
    return true
  }

  if (isPlain(key, "w")) {
    ctx.toggleWrapMode()
    return true
  }

  if (key.sequence === "/" && !key.ctrl && !key.meta) {
    key.preventDefault()
    if (!ctx.sidebarVisible) {
      ctx.setSidebarOverride(true)
    }
    ctx.setFocusPane("sidebar")
    ctx.setFilterOpen(true)
    return true
  }

  if (isShift(key, "c")) {
    if (ctx.source.mode !== "working") {
      ctx.showToast("Commit only available in working tree mode", "error")
      return true
    }
    key.preventDefault()
    ctx.focusCommit()
    return true
  }

  if (isPlain(key, "c")) {
    void ctx.openRefPicker()
    return true
  }

  if (isShift(key, "b")) {
    void ctx.branches.openBranchPicker()
    return true
  }

  if (isShift(key, "r")) {
    void ctx.openRepoPicker()
    return true
  }

  if (isPlain(key, "r")) {
    void ctx.handleRefresh()
    return true
  }

  if (key.name === "tab") {
    key.preventDefault()
    if (!ctx.sidebarVisible) {
      ctx.setFocusPane("diff")
    } else {
      ctx.setFocusPane(nextFocusPane(ctx.focusPane, openPanels(ctx.commitGraph.historyOpen, ctx.stashes.panelOpen)))
    }
    return true
  }

  if (key.sequence === "]" || isPlain(key, "n")) {
    ctx.jumpHunk(1)
    return true
  }

  if (key.sequence === "[" || isShift(key, "n")) {
    ctx.jumpHunk(-1)
    return true
  }

  if (isShift(key, "s")) {
    void ctx.handleStageAll()
    return true
  }

  if (isShift(key, "u")) {
    void ctx.handleUnstageAll()
    return true
  }

  const currentRow = ctx.rows.find((r) => r.id === ctx.selectedRowId)

  if (isPlain(key, "s") || (ctx.focusPane === "sidebar" && (key.name === "space" || key.sequence === " "))) {
    if (ctx.focusPane === "sidebar" && currentRow && currentRow.kind !== "file") {
      if (currentRow.kind === "section") ctx.toggleSectionCollapse(currentRow.section)
      else ctx.toggleDirCollapse(currentRow.section, currentRow.dirPath)
      return true
    }
    if (ctx.activeEntry) void ctx.handleToggleStage(ctx.activeEntry)
    else ctx.showToast("No file selected")
    return true
  }

  if (isPlain(key, "x") || isPlain(key, "d")) {
    if (ctx.source.mode !== "working") {
      ctx.showToast("Discard only available in working tree mode", "error")
      return true
    }
    if (!ctx.activeEntry) {
      ctx.showToast("No file selected")
      return true
    }
    if (ctx.activeEntry.section === "staged") {
      ctx.showToast("Unstage first before discarding", "error")
      return true
    }
    ctx.setOverlay({ kind: "discard", entry: ctx.activeEntry })
    return true
  }

  if (isPlain(key, "m")) {
    const blocked =
      ctx.source.mode !== "working"
        ? "Chunk actions only available in working tree mode"
        : !ctx.activeEntry
          ? "No file selected"
          : ctx.patchTruncated
            ? "Diff too large for chunk actions"
            : ctx.hunkCount === 0
              ? "No chunks in this file"
              : null
    if (blocked) {
      ctx.showToast(blocked)
      return true
    }
    const menuX = Math.max(ctx.sidebarVisible ? ctx.sidebarWidth + 2 : 2, ctx.termWidth - 38)
    ctx.handleOpenChunkMenu(menuX, 3)
    return true
  }

  if (isPlain(key, "e")) {
    if (ctx.focusPane === "sidebar" && currentRow && currentRow.kind !== "file") {
      return true
    }
    if (ctx.activeEntry) {
      void ctx.handleOpenEditor()
    }
    return true
  }

  if (isPlain(key, "f")) {
    if (ctx.focusPane === "sidebar" && currentRow && currentRow.kind !== "file") {
      return true
    }
    if (ctx.activeEntry) {
      void ctx.handleRevealFile()
    }
    return true
  }

  if (ctx.focusPane === "sidebar" && ctx.sidebarVisible) {
    if (isPlain(key, "j") || key.name === "down") {
      ctx.moveSidebarSelection(1)
      return true
    }
    if (isPlain(key, "k") || key.name === "up") {
      ctx.moveSidebarSelection(-1)
      return true
    }
    if (key.name === "return" || key.name === "enter") {
      if (!currentRow) return true
      if (currentRow.kind === "section") {
        ctx.toggleSectionCollapse(currentRow.section)
      } else if (currentRow.kind === "dir") {
        ctx.toggleDirCollapse(currentRow.section, currentRow.dirPath)
      } else {
        ctx.setActiveEntry(currentRow.entry)
        ctx.setFocusPane("diff")
      }
      return true
    }
    if (isPlain(key, "h") || key.name === "left") {
      if (!currentRow) return true
      if (currentRow.kind === "section" && !currentRow.collapsed) {
        ctx.toggleSectionCollapse(currentRow.section)
      } else if (currentRow.kind === "dir" && !currentRow.collapsed) {
        ctx.toggleDirCollapse(currentRow.section, currentRow.dirPath)
      }
      return true
    }
    if (isPlain(key, "l") || key.name === "right") {
      if (!currentRow) return true
      if (currentRow.kind === "section" && currentRow.collapsed) {
        ctx.toggleSectionCollapse(currentRow.section)
      } else if (currentRow.kind === "dir" && currentRow.collapsed) {
        ctx.toggleDirCollapse(currentRow.section, currentRow.dirPath)
      } else if (currentRow.kind === "file") {
        ctx.setFocusPane("diff")
      }
      return true
    }
    return false
  }

  const bodyHeight = Math.max(4, ctx.termHeight - 6)
  if (isPlain(key, "j") || key.name === "down") {
    ctx.diffScrollRef.current?.scrollBy(1)
    return true
  }
  if (isPlain(key, "k") || key.name === "up") {
    ctx.diffScrollRef.current?.scrollBy(-1)
    return true
  }
  if (key.ctrl && key.name === "d") {
    ctx.diffScrollRef.current?.scrollBy(Math.max(1, Math.floor(bodyHeight / 2)))
    return true
  }
  if (key.ctrl && key.name === "u") {
    ctx.diffScrollRef.current?.scrollBy(-Math.max(1, Math.floor(bodyHeight / 2)))
    return true
  }
  if (key.name === "pagedown") {
    ctx.diffScrollRef.current?.scrollBy(bodyHeight)
    return true
  }
  if (key.name === "pageup") {
    ctx.diffScrollRef.current?.scrollBy(-bodyHeight)
    return true
  }
  if (isPlain(key, "g")) {
    ctx.diffScrollRef.current?.scrollTo(0)
    return true
  }
  if (isShift(key, "g")) {
    ctx.diffScrollRef.current?.scrollTo(Infinity)
    return true
  }
  if (isPlain(key, "h") || key.name === "left") {
    if (ctx.sidebarVisible) {
      ctx.setFocusPane("sidebar")
    }
    return true
  }

  return false
}
