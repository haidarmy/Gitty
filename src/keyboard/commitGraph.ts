import { COMMIT_GRAPH_ACTIONS, type CommitGraphAction } from "../tree/commitGraph"
import { handleDialogKey } from "./dialog"
import { isPlain, type KeyEvent, type KeyboardContext } from "./types"

const PAGE_STEP = 10

function isEnter(key: KeyEvent): boolean {
  return key.name === "return" || key.name === "enter"
}

function actionForKey(key: KeyEvent): CommitGraphAction | undefined {
  return COMMIT_GRAPH_ACTIONS.find((item) => isPlain(key, item.shortcut))?.id
}

/** Search typing and list keys shared by the sidebar and the modal. */
function handleGraphKey(ctx: KeyboardContext, key: KeyEvent): boolean {
  const graph = ctx.commitGraph
  if (key.ctrl && key.name === "g") {
    key.preventDefault()
    graph.closeGraph()
    return true
  }
  if (graph.searchFocused && (key.name === "escape" || isEnter(key))) {
    key.preventDefault()
    if (key.name === "escape") graph.setQuery("")
    graph.setSearchFocused(false)
    return true
  }
  if (key.name === "up" || key.name === "down" || key.name === "pageup" || key.name === "pagedown") {
    key.preventDefault()
    const step = key.name.startsWith("page") ? PAGE_STEP : 1
    graph.moveSelection(key.name.endsWith("up") ? -step : step)
    return true
  }
  if (graph.searchFocused) return true

  if (key.name === "escape") {
    key.preventDefault()
    if (graph.historyOpen) ctx.setFocusPane("sidebar")
    else graph.closeGraph()
    return true
  }
  if (isPlain(key, "j") || isPlain(key, "k")) {
    graph.moveSelection(isPlain(key, "j") ? 1 : -1)
    return true
  }
  if (isEnter(key)) {
    key.preventDefault()
    graph.activateSelected()
    return true
  }
  if (key.sequence === "/" && !key.ctrl && !key.meta) {
    key.preventDefault()
    graph.setSearchFocused(true)
    return true
  }
  const action = actionForKey(key)
  const commit = graph.filtered.find((item) => item.sha === graph.selectedSha)
  if (!action) return false
  key.preventDefault()
  if (commit) graph.requestAction(commit, action)
  return true
}

export function handleCommitGraphOverlayKey(ctx: KeyboardContext, key: KeyEvent): boolean {
  const { overlay, setOverlay, commitGraph } = ctx

  if (overlay?.kind === "commit-graph") {
    handleGraphKey(ctx, key)
    return true
  }

  if (overlay?.kind === "commit-graph-confirm") {
    handleDialogKey(key, overlay.choice, (choice) => setOverlay({ ...overlay, choice }),
      () => void commitGraph.confirmAction(overlay.commit, overlay.action), commitGraph.backToGraph)
    return true
  }

  if (overlay?.kind === "commit-graph-menu") {
    key.preventDefault()
    const count = COMMIT_GRAPH_ACTIONS.length
    if (key.name === "escape") {
      commitGraph.backToGraph()
    } else if (key.name === "up" || key.name === "k") {
      setOverlay({ ...overlay, selectedIndex: (overlay.selectedIndex - 1 + count) % count })
    } else if (key.name === "down" || key.name === "j") {
      setOverlay({ ...overlay, selectedIndex: (overlay.selectedIndex + 1) % count })
    } else {
      const action = isEnter(key) ? COMMIT_GRAPH_ACTIONS[overlay.selectedIndex]?.id : actionForKey(key)
      if (action) commitGraph.requestAction(overlay.commit, action)
    }
    return true
  }

  return false
}

/** Sidebar graph section: its keys apply only while it has focus. */
export function handleCommitHistoryKey(ctx: KeyboardContext, key: KeyEvent): boolean {
  if (!ctx.commitGraph.historyOpen || ctx.focusPane !== "history" || !ctx.sidebarVisible) return false
  const graph = ctx.commitGraph
  if (handleGraphKey(ctx, key)) return true
  const { rows, selectedRowId } = ctx.commitGraph
  const at = rows.findIndex((item) => item.id === selectedRowId)
  const row = rows[at]
  const next = rows[at + 1]
  const parent = row && row.kind !== "commit" ? rows.find((item) => item.id === row.parentId) : undefined
  if (key.name === "left" || key.name === "right" || isPlain(key, "l")) {
    key.preventDefault()
    if (!row || graph.query.trim() !== "") {
      if (key.name !== "left") ctx.setFocusPane("diff")
      return true
    }
    if (key.name === "left") {
      if (row.kind === "commit" && row.expanded) void graph.toggleCommitExpanded(row.commit)
      else if (row.kind === "dir" && !row.collapsed) graph.toggleCommitDir(row.commit.sha, row.dirPath)
      else if (parent) graph.selectRow(parent)
    } else if (row.kind === "commit") {
      if (!row.expanded) void graph.toggleCommitExpanded(row.commit)
      else if (next && next.commit.sha === row.commit.sha) graph.selectRow(next)
    } else if (row.kind === "dir") {
      if (row.collapsed) graph.toggleCommitDir(row.commit.sha, row.dirPath)
      else if (next && "parentId" in next && next.parentId === row.id) graph.selectRow(next)
    } else {
      ctx.setFocusPane("diff")
    }
    return true
  }
  return false
}
