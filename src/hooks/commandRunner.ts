import { nextFocusPane, type FocusPane } from "../keyboard/types"
import type { ScrollBoxRenderable } from "@opentui/core"
import type { CommandId } from "../components/overlays/CommandPalette"
import type { DiffSource, GitFileEntry } from "../git/types"
import type { DiffChunk } from "../tree/types"
import type { SetOverlay, ShowToast } from "./types"
import type { ConflictResolutionApi } from "./useConflictResolution"

export interface ExecuteCommandContext {
  setOverlay: SetOverlay
  termHeight: number
  termWidth: number
  sidebarVisible: boolean
  sidebarWidth: number
  focusPane: FocusPane
  setFocusPane: (pane: FocusPane) => void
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
  openBranchPicker: () => Promise<void>
  openStashPicker: () => Promise<void>
  quitStashMode: () => void
  openRepoPicker: () => Promise<void>
  openThemePicker: () => void
  handleRefresh: () => Promise<void>
  setSidebarOverride: (value: boolean | null) => void
  setFilterOpen: (open: boolean) => void
  toggleThemeMode: () => void
  toggleNerdIcons: () => void
  conflict: ConflictResolutionApi
  onExit: () => void
  handleOpenEditor: () => Promise<void>
  handleRevealFile: () => Promise<void>
  openCommitGraph: () => void
  toggleCommitGraphLayout: () => void
  openPanels: readonly FocusPane[]
  toggleStashLayout: () => void
}

export function runCommand(ctx: ExecuteCommandContext, id: CommandId): void {
  ctx.setOverlay(null)
  const bodyHeight = Math.max(4, ctx.termHeight - 6)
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
        !ctx.sidebarVisible ? "diff" : nextFocusPane(ctx.focusPane, ctx.openPanels),
      )
      return
    case "hunk-next":
      if (ctx.sourceMode === "working" && ctx.activeEntry?.section === "conflicts") {
        ctx.conflict.jumpConflict(1)
      } else {
        ctx.jumpHunk(1)
      }
      return
    case "hunk-prev":
      if (ctx.sourceMode === "working" && ctx.activeEntry?.section === "conflicts") {
        ctx.conflict.jumpConflict(-1)
      } else {
        ctx.jumpHunk(-1)
      }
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
        ctx.showToast("Discard only available in working tree mode", "error")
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
        3,
      )
      return
    case "undo-chunk":
      void ctx.handleUndoChunk()
      return
    case "focus-commit":
      if (ctx.sourceMode !== "working") {
        ctx.showToast("Commit only available in working tree mode", "error")
        return
      }
      ctx.focusCommit()
      return
    case "commit-graph":
      ctx.openCommitGraph()
      return
    case "toggle-commit-graph-layout":
      ctx.toggleCommitGraphLayout()
      return
    case "switch-branch":
      void ctx.openBranchPicker()
      return
    case "compare-ref":
      void ctx.openRefPicker()
      return
    case "stashes":
      void ctx.openStashPicker()
      return
    case "settings":
      ctx.setOverlay({ kind: "settings", query: "", selectedIndex: 0 })
      return
    case "toggle-stash-layout":
      ctx.toggleStashLayout()
      return
    case "quit-stash-mode":
      if (ctx.sourceMode !== "working") ctx.quitStashMode()
      else ctx.showToast("Already in working tree", "error")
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
    case "open-editor":
      void ctx.handleOpenEditor()
      return
    case "reveal-file":
      void ctx.handleRevealFile()
      return
    case "conflict-accept-current":
      if (ctx.sourceMode !== "working" || ctx.activeEntry?.section !== "conflicts") {
        ctx.showToast("Select a conflicted file in MERGE CHANGES first", "error")
        return
      }
      if (ctx.conflict.conflictCount > 0) {
        void ctx.conflict.resolveConflict(ctx.conflict.conflictIndex, "current")
      } else {
        void ctx.conflict.resolveNonMarker("current")
      }
      return
    case "conflict-accept-incoming":
      if (ctx.sourceMode !== "working" || ctx.activeEntry?.section !== "conflicts") {
        ctx.showToast("Select a conflicted file in MERGE CHANGES first", "error")
        return
      }
      if (ctx.conflict.conflictCount > 0) {
        void ctx.conflict.resolveConflict(ctx.conflict.conflictIndex, "incoming")
      } else {
        void ctx.conflict.resolveNonMarker("incoming")
      }
      return
    case "conflict-accept-both":
      if (ctx.sourceMode !== "working" || ctx.activeEntry?.section !== "conflicts") {
        ctx.showToast("Select a conflicted file in MERGE CHANGES first", "error")
        return
      }
      if (ctx.conflict.conflictCount > 0) {
        void ctx.conflict.resolveConflict(ctx.conflict.conflictIndex, "both")
      } else {
        void ctx.conflict.resolveNonMarker("delete")
      }
      return
    case "conflict-accept-all-current":
      if (ctx.sourceMode !== "working" || ctx.activeEntry?.section !== "conflicts") {
        ctx.showToast("Select a conflicted file in MERGE CHANGES first", "error")
        return
      }
      void ctx.conflict.resolveAllConflicts("current")
      return
    case "conflict-accept-all-incoming":
      if (ctx.sourceMode !== "working" || ctx.activeEntry?.section !== "conflicts") {
        ctx.showToast("Select a conflicted file in MERGE CHANGES first", "error")
        return
      }
      void ctx.conflict.resolveAllConflicts("incoming")
      return
    case "conflict-toggle-view":
      if (ctx.sourceMode !== "working" || ctx.activeEntry?.section !== "conflicts") {
        ctx.showToast("Select a conflicted file in MERGE CHANGES first", "error")
        return
      }
      ctx.conflict.toggleConflictView()
      return
    case "toggle-view":
      if (ctx.sourceMode === "working" && ctx.activeEntry?.section === "conflicts") {
        ctx.conflict.toggleConflictView()
      } else {
        ctx.toggleDiffView()
      }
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
