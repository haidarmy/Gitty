import { type DiffRenderable, type ScrollBoxRenderable } from "@opentui/core"
import { useRenderer, useTerminalDimensions } from "@opentui/react"
import { useCallback, useEffect, useRef, useState } from "react"
import { AppView } from "./components/layout/AppView"
import type { DiffSource, GitFileEntry, RepoContext } from "./git/types"
import { openInEditor, revealInFileManager } from "./git/actions"
import { useChunkUndo } from "./hooks/useChunkUndo"
import { useConflictResolution } from "./hooks/useConflictResolution"
import { useKeyboardRouting } from "./hooks/useKeyboardRouting"
import { useLayoutControls } from "./hooks/useLayoutControls"
import { usePickers } from "./hooks/usePickers"
import { useRepoFiles } from "./hooks/useRepoFiles"
import { useSidebarNav } from "./hooks/useSidebarNav"
import { useWorkspaceRepos } from "./hooks/useWorkspaceRepos"
import { useStashes } from "./hooks/useStashes"
import { useSidebarResize } from "./hooks/useSidebarResize"
import { useCopyRelativePath } from "./hooks/useCopyRelativePath"
import { useWorkingActions } from "./hooks/useWorkingActions"
import type { OverlayState } from "./hooks/types"
import { buildKeyboardContext } from "./keyboard/context"
import type { ThemeMode } from "./theme"

const MIN_SPLIT_WIDTH = 100
const AUTO_HIDE_SIDEBAR_WIDTH = 80

export interface AppProps {
  repo: RepoContext
  initialSource?: DiffSource
  initialTheme?: ThemeMode
  initialThemeName?: string
  onExit: () => void
  /** Terminal columns kept clear on the right edge. */
  rightGutter?: number
}

export function App({
  repo: initialRepo,
  initialSource,
  initialTheme,
  initialThemeName,
  onExit,
  rightGutter = 0,
}: AppProps) {
  const renderer = useRenderer()
  const { width: termWidth, height: termHeight } = useTerminalDimensions()

  const [repo, setRepo] = useState<RepoContext>(initialRepo)
  const [source, setSource] = useState<DiffSource>(initialSource ?? { mode: "working" })
  const [hasCommits, setHasCommits] = useState<boolean>(repo.hasCommits)
  const [selectedRowId, setSelectedRowId] = useState<string | undefined>(undefined)
  const [focusPane, setFocusPane] = useState<"sidebar" | "diff">("sidebar")
  const [sidebarOverride, setSidebarOverride] = useState<boolean | null>(null)
  const [filterOpen, setFilterOpen] = useState<boolean>(false)
  const [filterQuery, setFilterQuery] = useState<string>("")
  const [diffView, setDiffView] = useState<"split" | "unified">("split")
  const [wrapMode, setWrapMode] = useState<"none" | "char">("none")
  const [commitMessage, setCommitMessage] = useState<string>("")
  const [commitFocused, setCommitFocused] = useState<boolean>(false)
  const [overlay, setOverlay] = useState<OverlayState>(null)
  const [toast, setToast] = useState<{ text: string; kind: "info" | "error" } | null>(null)

  const diffScrollRef = useRef<ScrollBoxRenderable | null>(null)
  const diffRef = useRef<DiffRenderable | null>(null)
  const activeEntryRef = useRef<GitFileEntry | undefined>(undefined)
  const selectedRowIdRef = useRef<string | undefined>(undefined)
  const handleOpenEditorRef = useRef<(entry?: GitFileEntry) => Promise<void>>(async () => {})
  const handleRevealFileRef = useRef<(entry?: GitFileEntry) => Promise<void>>(async () => {})
  const handleCopyRelativePathRef = useRef<(entry: GitFileEntry) => void>(() => {})

  const sidebarVisible = sidebarOverride ?? termWidth >= AUTO_HIDE_SIDEBAR_WIDTH
  const sidebarResize = useSidebarResize({ termWidth, visible: sidebarVisible })
  const sidebarWidth = sidebarResize.width
  const diffPaneWidth = Math.max(20, termWidth - sidebarWidth)
  const canSplit = diffPaneWidth >= MIN_SPLIT_WIDTH

  const showToast = useCallback((text: string, kind: "info" | "error" = "info") => {
    setToast({ text, kind })
  }, [])

  const blurInputs = useCallback(() => {
    setCommitFocused(false)
    setFilterOpen(false)
    renderer.currentFocusedRenderable?.blur()
  }, [renderer])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 3000)
    return () => clearTimeout(timer)
  }, [toast])

  const repoFiles = useRepoFiles({
    repo,
    source,
    diffView,
    canSplit,
    activeEntryRef,
    selectedRowIdRef,
    setSelectedRowId,
    diffScrollRef,
    diffRef,
    showToast,
  })

  const chunkUndo = useChunkUndo({
    repoRoot: repo.root,
    source,
    hasCommits,
    refreshFiles: repoFiles.refreshFiles,
    reloadPatch: repoFiles.reloadPatch,
    showToast,
  })

  const conflict = useConflictResolution({
    repoRoot: repo.root,
    source,
    activeEntry: repoFiles.activeEntry,
    diffPaneWidth,
    termHeight,
    patchReloadTick: repoFiles.patchReloadTick,
    diffScrollRef,
    refreshFiles: repoFiles.refreshFiles,
    reloadPatch: repoFiles.reloadPatch,
    recordChunkAction: chunkUndo.recordChunkAction,
    showToast,
  })

  const nav = useSidebarNav({
    files: repoFiles.files,
    sourceMode: source.mode,
    filterQuery,
    selectedRowId,
    setSelectedRowId,
    setActiveEntry: repoFiles.setActiveEntry,
    setFocusPane,
    blurInputs,
  })

  const working = useWorkingActions({
    repoRoot: repo.root,
    source,
    files: repoFiles.files,
    activeEntry: repoFiles.activeEntry,
    patch: repoFiles.patch,
    loadingPatch: repoFiles.loadingPatch,
    diffChunks: repoFiles.diffChunks,
    hunkIndex: repoFiles.hunkIndex,
    setHunkIndex: repoFiles.setHunkIndex,
    hasCommits,
    setHasCommits,
    sidebarVisible,
    sidebarWidth,
    termWidth,
    overlay,
    setOverlay,
    commitMessage,
    setCommitMessage,
    commitFocused,
    setCommitFocused,
    setSidebarOverride,
    setFilterOpen,
    setFocusPane,
    blurInputs,
    showToast,
    refreshFiles: repoFiles.refreshFiles,
    reloadPatch: repoFiles.reloadPatch,
    recordChunkAction: chunkUndo.recordChunkAction,
    clearChunkUndo: chunkUndo.clearChunkUndo,
    onOpenEditor: (entry) => void handleOpenEditorRef.current(entry),
    onRevealFile: (entry) => void handleRevealFileRef.current(entry),
    onCopyRelativePath: (entry) => handleCopyRelativePathRef.current(entry),
    onResolveAllConflicts: (choice, entry) => conflict.resolveAllConflicts(choice, entry),
  })

  const { onSwitchRepo, toggleSidebar, toggleDiffView, toggleWrapMode } = useLayoutControls({
    termWidth,
    autoHideSidebarWidth: AUTO_HIDE_SIDEBAR_WIDTH,
    minSplitWidth: MIN_SPLIT_WIDTH,
    canSplit,
    diffView,
    setDiffView,
    setWrapMode,
    setSidebarOverride,
    setFocusPane,
    setSelectedRowId,
    setCommitMessage,
    setFilterQuery,
    setSource,
    setHasCommits,
    activeEntryRef,
    selectedRowIdRef,
    diffScrollRef,
    repoFiles,
    nav,
    chunkUndo,
    showToast,
  })

  const workspace = useWorkspaceRepos({
    initialRepo,
    repo,
    setRepo,
    source,
    files: repoFiles.files,
    refreshFiles: repoFiles.refreshFiles,
    reloadPatch: repoFiles.reloadPatch,
    onSwitchRepo,
    blurInputs,
    setOverlay,
    showToast,
  })
  const handleOpenEditor = useCallback(async (targetEntry?: GitFileEntry) => {
    const entry = targetEntry ?? activeEntryRef.current
    if (!entry) return
    try {
      await openInEditor(repo.root, entry.path, renderer)
      await repoFiles.refreshFiles()
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error")
    }
  }, [repo.root, renderer, repoFiles.refreshFiles, showToast])

  const handleRevealFile = useCallback(async (targetEntry?: GitFileEntry) => {
    const entry = targetEntry ?? activeEntryRef.current
    if (!entry) return
    try {
      await revealInFileManager(repo.root, entry.path)
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error")
    }
  }, [repo.root, showToast])
  handleOpenEditorRef.current = handleOpenEditor
  handleRevealFileRef.current = handleRevealFile
  handleCopyRelativePathRef.current = useCopyRelativePath(renderer, showToast)

  const stashes = useStashes({
    repoRoot: repo.root, source, setSource, overlay, setOverlay, blurInputs,
    refreshFiles: repoFiles.refreshFiles, setNextPreferredId: repoFiles.setNextPreferredId,
    reloadPatch: repoFiles.reloadPatch, showToast,
  })

  const pickers = usePickers({
    renderer, initialTheme, initialThemeName, repoRoot: repo.root, sourceMode: source.mode,
    setSource, displayWorkspaceRepos: workspace.displayWorkspaceRepos,
    refreshWorkspaceRepos: workspace.refreshWorkspaceRepos, handleSelectRepo: workspace.handleSelectRepo,
    overlay, setOverlay, blurInputs, activeEntry: repoFiles.activeEntry, hunkCount: repoFiles.hunkCount,
    patchTruncated: repoFiles.patch?.truncated ?? false, handleToggleStage: working.handleToggleStage,
    handleOpenChunkMenu: working.handleOpenChunkMenu, handleUndoChunk: chunkUndo.handleUndoChunk,
    handleStageAll: working.handleStageAll, handleUnstageAll: working.handleUnstageAll,
    handleRefresh: working.handleRefresh, handleOpenEditor, handleRevealFile,
    focusCommit: working.focusCommit, moveSidebarSelection: nav.moveSidebarSelection,
    toggleViewMode: nav.toggleViewMode, jumpHunk: repoFiles.jumpHunk, diffScrollRef, focusPane,
    setFocusPane, sidebarVisible, sidebarWidth, termWidth, termHeight, setSidebarOverride,
    setFilterOpen, toggleWrapMode, toggleDiffView, toggleSidebar, onExit, showToast, conflict,
    openStashPicker: stashes.openStashPicker,
    quitStashMode: stashes.quitStashMode,
  })

  activeEntryRef.current = repoFiles.activeEntry
  selectedRowIdRef.current = selectedRowId

  useKeyboardRouting(
    buildKeyboardContext({
      app: {
        onExit, overlay, setOverlay, showToast, blurInputs, setFocusPane, setFilterOpen,
        setSidebarOverride, toggleWrapMode, toggleDiffView, toggleSidebar, sidebarVisible,
        sidebarWidth, termWidth, termHeight, focusPane, source, repoRoot: repo.root,
        selectedRowId, filterOpen, filterQuery, setFilterQuery, commitFocused,
        handleOpenEditor, handleRevealFile,
      },
      repoFiles,
      nav,
      working,
      chunkUndo,
      pickers,
      workspace,
      stashes,
      conflict,
      diffScrollRef,
    }),
  )

  return (
    <AppView
      repoFiles={repoFiles} nav={nav} working={working} pickers={pickers} workspace={workspace} conflict={conflict}
      stashes={stashes} repo={repo} source={source} toast={toast} diffView={diffView} canSplit={canSplit}
      wrapMode={wrapMode} sidebarVisible={sidebarVisible} sidebarResize={sidebarResize}
      selectedRowId={selectedRowId} filterOpen={filterOpen} filterQuery={filterQuery}
      focusPane={focusPane} overlay={overlay} setOverlay={setOverlay}
      termWidth={termWidth} termHeight={termHeight}
      commitMessage={commitMessage} commitFocused={commitFocused}
      diffScrollRef={diffScrollRef} diffRef={diffRef}
      setFilterQuery={setFilterQuery} setCommitMessage={setCommitMessage}
      setFocusPane={setFocusPane} setCommitFocused={setCommitFocused}
      setFilterOpen={setFilterOpen} blurInputs={blurInputs}
      toggleDiffView={toggleDiffView} onExit={onExit}
      rightGutter={rightGutter}
    />
  )
}
