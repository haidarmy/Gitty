import type { ScrollBoxRenderable } from "@opentui/core"
import type { RefObject } from "react"
import type { DiffSource } from "../git/types"
import type { OverlayState, SetOverlay, ShowToast } from "../hooks/types"
import type { BranchPickerApi } from "../hooks/useBranchPicker"
import type { ChunkUndoApi } from "../hooks/useChunkUndo"
import type { ConflictResolutionApi } from "../hooks/useConflictResolution"
import type { PickersApi } from "../hooks/usePickers"
import type { RepoFilesApi } from "../hooks/useRepoFiles"
import type { SidebarNavApi } from "../hooks/useSidebarNav"
import type { WorkingActionsApi } from "../hooks/useWorkingActions"
import type { StashesApi } from "../hooks/useStashes"
import type { WorkspaceReposApi } from "../hooks/useWorkspaceRepos"
import type { FocusPane, KeyboardContext } from "./types"

export interface KeyboardAppInput {
  onExit: () => void
  overlay: OverlayState
  setOverlay: SetOverlay
  showToast: ShowToast
  blurInputs: () => void
  setFocusPane: (pane: FocusPane) => void
  setFilterOpen: (open: boolean) => void
  setSidebarOverride: (value: boolean | null) => void
  toggleWrapMode: () => void
  toggleDiffView: () => void
  toggleSidebar: () => void
  sidebarVisible: boolean
  sidebarWidth: number
  termWidth: number
  termHeight: number
  focusPane: FocusPane
  source: DiffSource
  repoRoot: string
  selectedRowId: string | undefined
  filterOpen: boolean
  filterQuery: string
  setFilterQuery: (query: string) => void
  commitFocused: boolean
  commitMessage: string
  handleOpenEditor: () => Promise<void>
  handleRevealFile: () => Promise<void>
}

export interface KeyboardContextInputs {
  app: KeyboardAppInput
  repoFiles: RepoFilesApi
  nav: SidebarNavApi
  working: WorkingActionsApi
  chunkUndo: ChunkUndoApi
  pickers: PickersApi
  workspace: WorkspaceReposApi
  conflict: ConflictResolutionApi
  stashes: StashesApi
  branches: BranchPickerApi
  commitGraph: KeyboardContext["commitGraph"]
  diffScrollRef: RefObject<ScrollBoxRenderable | null>
}

export function buildKeyboardContext(inputs: KeyboardContextInputs): KeyboardContext {
  const { app, repoFiles, nav, working, chunkUndo, pickers, workspace, stashes, branches, commitGraph } = inputs
  return {
    onExit: app.onExit,
    overlay: app.overlay,
    setOverlay: app.setOverlay,
    showToast: app.showToast,
    blurInputs: app.blurInputs,
    setFocusPane: app.setFocusPane,
    setFilterOpen: app.setFilterOpen,
    setSidebarOverride: app.setSidebarOverride,
    toggleViewMode: nav.toggleViewMode,
    toggleWrapMode: app.toggleWrapMode,
    toggleDiffView: app.toggleDiffView,
    toggleSidebar: app.toggleSidebar,
    sidebarVisible: app.sidebarVisible,
    sidebarWidth: app.sidebarWidth,
    termWidth: app.termWidth,
    termHeight: app.termHeight,
    focusPane: app.focusPane,
    source: app.source,
    repoRoot: app.repoRoot,
    activeEntry: repoFiles.activeEntry,
    patchTruncated: repoFiles.patch?.truncated ?? false,
    hunkCount: repoFiles.hunkCount,
    rows: nav.rows,
    selectedRowId: app.selectedRowId,
    setActiveEntry: repoFiles.setActiveEntry,
    moveSidebarSelection: nav.moveSidebarSelection,
    toggleSectionCollapse: nav.toggleSectionCollapse,
    toggleDirCollapse: nav.toggleDirCollapse,
    handleToggleStage: working.handleToggleStage,
    handleStageAll: working.handleStageAll,
    handleUnstageAll: working.handleUnstageAll,
    handleOpenChunkMenu: working.handleOpenChunkMenu,
    handleUndoChunk: chunkUndo.handleUndoChunk,
    handleConfirmDiscard: working.handleConfirmDiscard,
    handleOpenEditor: app.handleOpenEditor,
    handleRevealFile: app.handleRevealFile,
    handleContextMenuAction: working.handleContextMenuAction,
    handleChunkMenuAction: working.handleChunkMenuAction,
    jumpHunk: repoFiles.jumpHunk,
    diffScrollRef: inputs.diffScrollRef,
    filterOpen: app.filterOpen,
    filterQuery: app.filterQuery,
    setFilterQuery: app.setFilterQuery,
    commitFocused: app.commitFocused,
    commitMessage: app.commitMessage,
    commitGraph,
    stashes,
    branches,
    openCommandPalette: pickers.openCommandPalette,
    openThemePicker: pickers.openThemePicker,
    openRefPicker: pickers.openRefPicker,
    openRepoPicker: pickers.openRepoPicker,
    filteredCommands: pickers.filteredCommands,
    commandSelectedIndex: pickers.commandSelectedIndex,
    setCommandSelectedIndex: pickers.setCommandSelectedIndex,
    executeCommand: pickers.executeCommand,
    refOptions: pickers.refOptions,
    refSelectedIndex: pickers.refSelectedIndex,
    setRefSelectedIndex: pickers.setRefSelectedIndex,
    handleSelectRefOption: pickers.handleSelectRefOption,
    filteredWorkspaceRepos: pickers.filteredWorkspaceRepos,
    repoSelectedIndex: pickers.repoSelectedIndex,
    setRepoSelectedIndex: pickers.setRepoSelectedIndex,
    handleSelectRepo: workspace.handleSelectRepo,
    filteredThemes: pickers.filteredThemes,
    themeSelectedIndex: pickers.themeSelectedIndex,
    setThemeSelectedIndex: pickers.setThemeSelectedIndex,
    setThemeName: pickers.setThemeName,
    themeMode: pickers.themeMode,
    toggleThemeMode: pickers.toggleThemeMode,
    toggleNerdIcons: pickers.toggleNerdIcons,
    focusCommit: working.focusCommit,
    handleRefresh: working.handleRefresh,
    conflict: inputs.conflict,
  }
}
