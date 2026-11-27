import { type DiffRenderable, type ScrollBoxRenderable } from "@opentui/core"
import { useRenderer, useTerminalDimensions } from "@opentui/react"
import { useCallback, useEffect, useRef, useState } from "react"
import { AppView } from "./components/layout/AppView"
import type { DiffSource, GitFileEntry, RepoContext, WorkspaceRepo } from "./git/types"
import { useChunkUndo } from "./hooks/useChunkUndo"
import { useKeyboardRouting } from "./hooks/useKeyboardRouting"
import { usePickers } from "./hooks/usePickers"
import { useRepoFiles } from "./hooks/useRepoFiles"
import { useSidebarNav } from "./hooks/useSidebarNav"
import { useWorkspaceRepos } from "./hooks/useWorkspaceRepos"
import { useSidebarResize } from "./hooks/useSidebarResize"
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
}

export function App({
  repo: initialRepo,
  initialSource,
  initialTheme,
  initialThemeName,
  onExit,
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
  })

  const onSwitchRepo = useCallback(
    (item: WorkspaceRepo) => {
      repoFiles.resetPatch()
      activeEntryRef.current = undefined
      selectedRowIdRef.current = undefined
      repoFiles.setActiveEntry(undefined)
      setSelectedRowId(undefined)
      setCommitMessage("")
      setFilterQuery("")
      nav.resetSidebarNav()
      chunkUndo.clearChunkUndo()
      setSource({ mode: "working" })
      setHasCommits(item.repo.hasCommits)
    },
    [chunkUndo, nav, repoFiles],
  )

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

  const toggleSidebar = useCallback(() => {
    setSidebarOverride((prev) => {
      const current = prev ?? termWidth >= AUTO_HIDE_SIDEBAR_WIDTH
      const next = !current
      if (!next) setFocusPane("diff")
      return next
    })
  }, [termWidth])

  const toggleDiffView = useCallback(() => {
    if (!canSplit && diffView === "split") {
      setDiffView("unified")
      return
    }
    if (!canSplit && diffView === "unified") {
      showToast(`Terminal too narrow for split view (<${MIN_SPLIT_WIDTH} cols)`, "error")
      return
    }
    setDiffView((v) => (v === "split" ? "unified" : "split"))
  }, [canSplit, diffView, showToast])

  const toggleWrapMode = useCallback(() => {
    setWrapMode((w) => (w === "none" ? "char" : "none"))
  }, [])

  const pickers = usePickers({
    renderer,
    initialTheme,
    initialThemeName,
    repoRoot: repo.root,
    sourceMode: source.mode,
    setSource,
    displayWorkspaceRepos: workspace.displayWorkspaceRepos,
    refreshWorkspaceRepos: workspace.refreshWorkspaceRepos,
    handleSelectRepo: workspace.handleSelectRepo,
    overlay,
    setOverlay,
    blurInputs,
    activeEntry: repoFiles.activeEntry,
    hunkCount: repoFiles.hunkCount,
    patchTruncated: repoFiles.patch?.truncated ?? false,
    handleToggleStage: working.handleToggleStage,
    handleOpenChunkMenu: working.handleOpenChunkMenu,
    handleUndoChunk: chunkUndo.handleUndoChunk,
    handleStageAll: working.handleStageAll,
    handleUnstageAll: working.handleUnstageAll,
    handleRefresh: working.handleRefresh,
    focusCommit: working.focusCommit,
    moveSidebarSelection: nav.moveSidebarSelection,
    toggleViewMode: nav.toggleViewMode,
    jumpHunk: repoFiles.jumpHunk,
    diffScrollRef,
    focusPane,
    setFocusPane,
    sidebarVisible,
    sidebarWidth,
    termWidth,
    termHeight,
    setSidebarOverride,
    setFilterOpen,
    toggleWrapMode,
    toggleDiffView,
    toggleSidebar,
    onExit,
    showToast,
  })

  activeEntryRef.current = repoFiles.activeEntry
  selectedRowIdRef.current = selectedRowId

  useKeyboardRouting(
    buildKeyboardContext({
      app: {
        onExit,
        overlay,
        setOverlay,
        showToast,
        blurInputs,
        setFocusPane,
        setFilterOpen,
        setSidebarOverride,
        toggleWrapMode,
        toggleDiffView,
        toggleSidebar,
        sidebarVisible,
        sidebarWidth,
        termWidth,
        termHeight,
        focusPane, source, repoRoot: repo.root, selectedRowId,
        filterOpen, filterQuery, setFilterQuery, commitFocused,
      },
      repoFiles,
      nav,
      working,
      chunkUndo,
      pickers,
      workspace,
      diffScrollRef,
    }),
  )

  return (
    <AppView
      repoFiles={repoFiles} nav={nav} working={working} pickers={pickers} workspace={workspace}
      repo={repo} source={source} toast={toast} diffView={diffView} canSplit={canSplit}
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
    />
  )
}
