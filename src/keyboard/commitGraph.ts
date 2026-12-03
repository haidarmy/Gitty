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
    graph.viewSelected()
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
  if (handleGraphKey(ctx, key)) return true
  if (key.name === "left") return true
  if (key.name === "right" || isPlain(key, "l")) {
    ctx.setFocusPane("diff")
    return true
  }
  return false
}
