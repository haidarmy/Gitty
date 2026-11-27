import type { ScrollBoxRenderable } from "@opentui/core"
import type { CommandId } from "../components/overlays/CommandPalette"
import type { DiffSource, GitFileEntry } from "../git/types"
import type { DiffChunk } from "../tree/types"
import type { SetOverlay, ShowToast } from "./types"

export interface ExecuteCommandContext {
  setOverlay: SetOverlay
  termHeight: number
  termWidth: number
  sidebarVisible: boolean
  sidebarWidth: number
  focusPane: "sidebar" | "diff"
  setFocusPane: (pane: "sidebar" | "diff") => void
  diffScrollRef: { current: ScrollBoxRenderable | null }
  moveSidebarSelection: (delta: 1 | -1) => void
  jumpHunk: (delta: 1 | -1) => void
  toggleViewMode: () => void
  toggleWrapMode: () => void
  toggleDiffView: () => void
  toggleSidebar: () => void
  activeEntry: GitFileEntry | undefined
  handleToggleStage: (entry: GitFileEntry) => Promise<void>
  handleStageAll: () => Promise<void>
  handleUnstageAll: () => Promise<void>
  sourceMode: DiffSource["mode"]
  showToast: ShowToast
  hunkCount: number
  patchTruncated: boolean
  handleOpenChunkMenu: (x: number, y: number, targetChunk?: DiffChunk) => void
  handleUndoChunk: () => Promise<void>
  focusCommit: () => void
  openRefPicker: () => Promise<void>
  openRepoPicker: () => Promise<void>
  openThemePicker: () => void
  handleRefresh: () => Promise<void>
  setSidebarOverride: (value: boolean | null) => void
  setFilterOpen: (open: boolean) => void
  toggleThemeMode: () => void
  toggleNerdIcons: () => void
  onExit: () => void
}

export function runCommand(ctx: ExecuteCommandContext, id: CommandId): void {
  ctx.setOverlay(null)
  const bodyHeight = Math.max(4, ctx.termHeight - 4)
  switch (id) {
    case "nav-down":
      if (ctx.focusPane === "sidebar" && ctx.sidebarVisible) ctx.moveSidebarSelection(1)
      else ctx.diffScrollRef.current?.scrollBy(1)
      return
    case "nav-up":
      if (ctx.focusPane === "sidebar" && ctx.sidebarVisible) ctx.moveSidebarSelection(-1)
      else ctx.diffScrollRef.current?.scrollBy(-1)
      return
    case "focus-pane":
      ctx.setFocusPane(
        !ctx.sidebarVisible ? "diff" : ctx.focusPane === "sidebar" ? "diff" : "sidebar",
      )
      return
    case "hunk-next":
      ctx.jumpHunk(1)
      return
    case "hunk-prev":
      ctx.jumpHunk(-1)
      return
    case "scroll-half-down":
      ctx.diffScrollRef.current?.scrollBy(Math.max(1, Math.floor(bodyHeight / 2)))
      return
    case "scroll-half-up":
      ctx.diffScrollRef.current?.scrollBy(-Math.max(1, Math.floor(bodyHeight / 2)))
      return
    case "scroll-top":
      ctx.diffScrollRef.current?.scrollTo(0)
      return
    case "scroll-bottom":
      ctx.diffScrollRef.current?.scrollTo(Infinity)
      return
    case "stage-toggle":
      if (ctx.activeEntry) void ctx.handleToggleStage(ctx.activeEntry)
      return
    case "stage-all":
      void ctx.handleStageAll()
      return
    case "unstage-all":
      void ctx.handleUnstageAll()
      return
    case "discard":
      if (ctx.sourceMode !== "working") {
        ctx.showToast("Discard only available in Working Tree mode", "error")
        return
      }
      if (!ctx.activeEntry) return
      if (ctx.activeEntry.section === "staged") {
        ctx.showToast("Unstage first before discarding", "error")
        return
      }
      ctx.setOverlay({ kind: "discard", entry: ctx.activeEntry })
      return
    case "chunk-menu":
      if (ctx.sourceMode !== "working" || ctx.hunkCount === 0 || ctx.patchTruncated) return
      ctx.handleOpenChunkMenu(
        Math.max(ctx.sidebarVisible ? ctx.sidebarWidth + 2 : 2, ctx.termWidth - 38),
        2,
      )
      return
    case "undo-chunk":
      void ctx.handleUndoChunk()
      return
    case "focus-commit":
      if (ctx.sourceMode !== "working") {
        ctx.showToast("Commit only available in Working Tree mode", "error")
        return
      }
      ctx.focusCommit()
      return
    case "compare-ref":
      void ctx.openRefPicker()
      return
    case "switch-repo":
      void ctx.openRepoPicker()
      return
    case "filter-files":
      if (!ctx.sidebarVisible) ctx.setSidebarOverride(true)
      ctx.setFocusPane("sidebar")
      ctx.setFilterOpen(true)
      return
    case "refresh":
      void ctx.handleRefresh()
      return
    case "toggle-view":
      ctx.toggleDiffView()
      return
    case "toggle-wrap":
      ctx.toggleWrapMode()
      return
    case "toggle-tree":
      ctx.toggleViewMode()
      return
    case "toggle-sidebar":
      ctx.toggleSidebar()
      return
    case "theme-picker":
      ctx.openThemePicker()
      return
    case "toggle-theme-mode":
      ctx.toggleThemeMode()
      return
    case "toggle-icons":
      ctx.toggleNerdIcons()
      return
    case "quit":
      ctx.onExit()
      return
  }
}
