import type { ScrollBoxRenderable } from "@opentui/core"
import type { useKeyboard } from "@opentui/react"
import type { CommandItem } from "../components/overlays/CommandPalette"
import type { ChunkContextMenuActionId, FileContextMenuActionId } from "../components/overlays/ContextMenu"
import type { RefPickerOption } from "../components/overlays/RefPickerModal"
import type { DiffSource, GitFileEntry, WorkspaceRepo } from "../git/types"
import type { SidebarRow } from "../tree/types"
import type { ThemeMode } from "../theme"
import type { OverlayState, SetOverlay, ShowToast } from "../hooks/types"
import type { ConflictResolutionApi } from "../hooks/useConflictResolution"
import type { BranchPickerApi } from "../hooks/useBranchPicker"
import type { StashesApi } from "../hooks/useStashes"
import type { CommitGraphApi } from "../hooks/useCommitGraph"

export type KeyEvent = Parameters<Parameters<typeof useKeyboard>[0]>[0]

export type FocusPane = "history" | "stashes" | "sidebar" | "diff"

export interface KeyboardContext {
  onExit: () => void
  overlay: OverlayState
  setOverlay: SetOverlay
  showToast: ShowToast
  blurInputs: () => void
  setFocusPane: (pane: FocusPane) => void
  setFilterOpen: (open: boolean) => void
  setSidebarOverride: (value: boolean | null) => void
  toggleViewMode: () => void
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
  activeEntry: GitFileEntry | undefined
  patchTruncated: boolean
  hunkCount: number
  rows: SidebarRow[]
  selectedRowId: string | undefined
  setActiveEntry: (entry: GitFileEntry) => void
  moveSidebarSelection: (delta: 1 | -1) => void
  toggleSectionCollapse: (section: GitFileEntry["section"]) => void
  toggleDirCollapse: (section: GitFileEntry["section"], dirPath: string) => void
  handleToggleStage: (entry: GitFileEntry) => Promise<void>
  handleStageAll: () => Promise<void>
  handleUnstageAll: () => Promise<void>
  handleOpenChunkMenu: (x: number, y: number) => void
  handleUndoChunk: () => Promise<void>
  handleConfirmDiscard: () => Promise<void>
  handleOpenEditor: () => Promise<void>
  handleRevealFile: () => Promise<void>
  handleContextMenuAction: (entry: GitFileEntry, action: FileContextMenuActionId) => void
  handleChunkMenuAction: (
    entry: GitFileEntry,
    chunk: Extract<OverlayState, { kind: "chunk-menu" }>["chunk"],
    action: ChunkContextMenuActionId,
  ) => Promise<void>
  jumpHunk: (delta: 1 | -1) => void
  diffScrollRef: { current: ScrollBoxRenderable | null }
  filterOpen: boolean
  filterQuery: string
  setFilterQuery: (query: string) => void
  commitFocused: boolean
  commitMessage: string
  openCommandPalette: () => void
  openThemePicker: () => void
  openRefPicker: () => Promise<void>
  openRepoPicker: () => Promise<void>
  filteredCommands: CommandItem[]
  commandSelectedIndex: number
  setCommandSelectedIndex: (value: number | ((prev: number) => number)) => void
  executeCommand: (id: CommandItem["id"]) => void
  refOptions: RefPickerOption[]
  refSelectedIndex: number
  setRefSelectedIndex: (value: number | ((prev: number) => number)) => void
  handleSelectRefOption: (option: RefPickerOption) => void
  filteredWorkspaceRepos: WorkspaceRepo[]
  repoSelectedIndex: number
  setRepoSelectedIndex: (value: number | ((prev: number) => number)) => void
  handleSelectRepo: (item: WorkspaceRepo) => void
  filteredThemes: string[]
  themeSelectedIndex: number
  setThemeSelectedIndex: (value: number | ((prev: number) => number)) => void
  setThemeName: (name: string) => void
  themeMode: ThemeMode
  toggleThemeMode: () => void
  toggleNerdIcons: () => void
  focusCommit: () => void
  handleRefresh: () => Promise<void>
  stashes: StashesApi
  branches: BranchPickerApi
  conflict: ConflictResolutionApi
  commitGraph: CommitGraphApi
}

export function isShift(key: KeyEvent, ch: string): boolean {
  return (
    !key.ctrl &&
    !key.meta &&
    !key.super &&
    ((key.name.toLowerCase() === ch && key.shift) || key.sequence === ch.toUpperCase())
  )
}

export function isPlain(key: KeyEvent, ch: string): boolean {
  return (
    !key.ctrl &&
    !key.meta &&
    !key.super &&
    key.name.toLowerCase() === ch &&
    !key.shift &&
    (ch === ch.toUpperCase() || key.sequence !== ch.toUpperCase())
  )
}

/** Sidebar sections that are expanded, in screen order. */
export function openPanels(historyOpen: boolean, stashesOpen: boolean): FocusPane[] {
  return [...(historyOpen ? (["history"] as const) : []), ...(stashesOpen ? (["stashes"] as const) : [])]
}

/** Tab order follows the screen: files, the open sidebar sections, diff. */
export function nextFocusPane(pane: FocusPane, panels: readonly FocusPane[]): FocusPane {
  const order: FocusPane[] = ["sidebar", ...panels, "diff"]
  const index = order.indexOf(pane)
  return index < 0 ? "sidebar" : order[(index + 1) % order.length]!
}
