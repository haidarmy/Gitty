import type { CliRenderer, ScrollBoxRenderable, SyntaxStyle } from "@opentui/core"
import { useCallback, useEffect, useMemo, useState, type RefObject } from "react"
import { filterCommands } from "../components/overlays/CommandPalette"
import type { CommandId, CommandItem } from "../components/overlays/CommandPalette"
import { buildRefPickerOptions } from "../components/overlays/RefPickerModal"
import type { RefPickerOption } from "../components/overlays/RefPickerModal"
import { filterWorkspaceRepos } from "../components/overlays/RepoPickerModal"
import { loadRefs } from "../git/refs"
import type { DiffSource, GitFileEntry, GitRefItem, WorkspaceRepo } from "../git/types"
import type { DiffChunk } from "../tree/types"
import {
  detectNerdFontSupport,
  getTerminalKey,
  loadUserConfig,
  resolveNerdIcons,
  saveUserConfig,
} from "../icons"
import {
  DEFAULT_THEME_NAME,
  THEME_NAMES,
  createSyntaxStyle,
  getTheme,
  type Theme,
  type ThemeMode,
} from "../theme"
import type { FocusPane } from "../keyboard/types"
import type { OverlayState, SetOverlay, ShowToast } from "./types"
import { runCommand, type ExecuteCommandContext } from "./commandRunner"
import type { ConflictResolutionApi } from "./useConflictResolution"

export interface UsePickersOptions {
  renderer: CliRenderer
  initialTheme?: ThemeMode
  initialThemeName?: string
  repoRoot: string
  sourceMode: DiffSource["mode"]
  setSource: (source: DiffSource) => void
  displayWorkspaceRepos: readonly WorkspaceRepo[]
  refreshWorkspaceRepos: () => Promise<void>
  handleSelectRepo: (item: WorkspaceRepo) => void
  overlay: OverlayState
  setOverlay: SetOverlay
  blurInputs: () => void
  activeEntry: GitFileEntry | undefined
  hunkCount: number
  patchTruncated: boolean
  handleToggleStage: (entry: GitFileEntry) => Promise<void>
  handleOpenChunkMenu: (x: number, y: number, targetChunk?: DiffChunk) => void
  handleUndoChunk: () => Promise<void>
  handleStageAll: () => Promise<void>
  handleUnstageAll: () => Promise<void>
  handleRefresh: () => Promise<void>
  handleOpenEditor: () => Promise<void>
  handleRevealFile: () => Promise<void>
  focusCommit: () => void
  moveSidebarSelection: (delta: 1 | -1) => void
  toggleViewMode: () => void
  jumpHunk: (delta: 1 | -1) => void
  diffScrollRef: RefObject<ScrollBoxRenderable | null>
  focusPane: FocusPane
  setFocusPane: (pane: FocusPane) => void
  sidebarVisible: boolean
  sidebarWidth: number
  termWidth: number
  termHeight: number
  setSidebarOverride: (value: boolean | null) => void
  setFilterOpen: (open: boolean) => void
  toggleWrapMode: () => void
  toggleDiffView: () => void
  toggleSidebar: () => void
  onExit: () => void
  showToast: ShowToast
  conflict: ConflictResolutionApi
  openStashPicker: () => Promise<void>
  quitStashMode: () => void
  openBranchPicker: () => Promise<void>
  openCommitGraph: () => void
  toggleCommitGraphLayout: () => void
  openPanels: readonly FocusPane[]
  toggleStashLayout: () => void
}

export interface PickersApi {
  theme: Theme
  syntaxStyle: SyntaxStyle
  themeName: string
  themeMode: ThemeMode
  nerdIcons: boolean
  setThemeName: (name: string) => void
  filteredThemes: string[]
  themeQuery: string
  themeSelectedIndex: number
  setThemeSelectedIndex: (value: number | ((prev: number) => number)) => void
  openThemePicker: () => void
  handleThemeQueryChange: (query: string) => void
  handleSelectTheme: (name: string) => void
  toggleThemeMode: () => void
  toggleNerdIcons: () => void
  loadingRefs: boolean
  refOptions: RefPickerOption[]
  refQuery: string
  setRefQuery: (query: string) => void
  refSelectedIndex: number
  setRefSelectedIndex: (value: number | ((prev: number) => number)) => void
  openRefPicker: () => Promise<void>
  handleSelectRefOption: (option: RefPickerOption) => void
  filteredWorkspaceRepos: WorkspaceRepo[]
  repoQuery: string
  setRepoQuery: (query: string) => void
  repoSelectedIndex: number
  setRepoSelectedIndex: (value: number | ((prev: number) => number)) => void
  loadingRepos: boolean
  openRepoPicker: () => Promise<void>
  commandQuery: string
  setCommandQuery: (query: string) => void
  commandSelectedIndex: number
  setCommandSelectedIndex: (value: number | ((prev: number) => number)) => void
  filteredCommands: CommandItem[]
  openCommandPalette: () => void
  executeCommand: (id: CommandId) => void
}

export function usePickers({
  renderer,
  initialTheme,
  initialThemeName,
  repoRoot,
  sourceMode,
  setSource,
  displayWorkspaceRepos,
  refreshWorkspaceRepos,
  handleSelectRepo,
  overlay,
  setOverlay,
  blurInputs,
  activeEntry,
  hunkCount,
  patchTruncated,
  handleToggleStage,
  handleOpenChunkMenu,
  handleUndoChunk,
  handleStageAll,
  handleUnstageAll,
  handleRefresh,
  handleOpenEditor,
  handleRevealFile,
  focusCommit,
  moveSidebarSelection,
  toggleViewMode,
  jumpHunk,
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
  conflict,
  openStashPicker,
  openCommitGraph, toggleCommitGraphLayout, openPanels, toggleStashLayout,
  quitStashMode, openBranchPicker,
}: UsePickersOptions): PickersApi {
  const savedConfig = useMemo(() => loadUserConfig(), [])
  const [themeName, setThemeName] = useState<string>(
    initialThemeName ?? savedConfig.themeName ?? DEFAULT_THEME_NAME,
  )
  const [themeMode, setThemeMode] = useState<ThemeMode>(
    initialTheme ?? savedConfig.themeMode ?? "dark",
  )
  const supportsNerdFonts = useMemo(() => detectNerdFontSupport(), [])
  const [nerdIcons, setNerdIcons] = useState<boolean>(() => resolveNerdIcons(savedConfig))
  const [themeQuery, setThemeQuery] = useState<string>("")
  const [themeSelectedIndex, setThemeSelectedIndex] = useState<number>(0)
  const [commandQuery, setCommandQuery] = useState<string>("")
  const [commandSelectedIndex, setCommandSelectedIndex] = useState<number>(0)

  const theme = useMemo(() => getTheme(themeName, themeMode), [themeName, themeMode])
  const syntaxStyle = useMemo(() => createSyntaxStyle(renderer, theme), [renderer, theme])
  useEffect(() => {
    renderer.setBackgroundColor(theme.background)
    return () => {
      syntaxStyle.destroy()
    }
  }, [renderer, syntaxStyle, theme.background])

  const [refs, setRefs] = useState<GitRefItem[]>([])
  const [loadingRefs, setLoadingRefs] = useState<boolean>(false)
  const [refQuery, setRefQuery] = useState<string>("")
  const [refSelectedIndex, setRefSelectedIndex] = useState<number>(0)
  const [loadingRepos, setLoadingRepos] = useState<boolean>(false)
  const [repoQuery, setRepoQuery] = useState<string>("")
  const [repoSelectedIndex, setRepoSelectedIndex] = useState<number>(0)

  const openRefPicker = useCallback(async () => {
    setOverlay({ kind: "ref-picker" })
    setRefQuery("")
    setRefSelectedIndex(0)
    setLoadingRefs(true)
    try {
      const loaded = await loadRefs(repoRoot)
      setRefs(loaded)
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error")
    } finally {
      setLoadingRefs(false)
    }
  }, [repoRoot, setOverlay, showToast])

  const refOptions = useMemo(() => buildRefPickerOptions(refs, refQuery), [refs, refQuery])

  useEffect(() => {
    if (refSelectedIndex >= refOptions.length) {
      setRefSelectedIndex(Math.max(0, refOptions.length - 1))
    }
  }, [refOptions.length, refSelectedIndex])

  const handleSelectRefOption = useCallback(
    (opt: RefPickerOption) => {
      setOverlay(null)
      setSource(opt.source)
      showToast(
        opt.source.mode === "working"
          ? "Switched to working tree"
          : `Comparing ${opt.source.label}`,
      )
    },
    [setOverlay, setSource, showToast],
  )

  const filteredWorkspaceRepos = useMemo(
    () => filterWorkspaceRepos(displayWorkspaceRepos, repoQuery),
    [displayWorkspaceRepos, repoQuery],
  )

  useEffect(() => {
    if (repoSelectedIndex >= filteredWorkspaceRepos.length) {
      setRepoSelectedIndex(Math.max(0, filteredWorkspaceRepos.length - 1))
    }
  }, [filteredWorkspaceRepos.length, repoSelectedIndex])

  const openRepoPicker = useCallback(async () => {
    blurInputs()
    setRepoQuery("")
    const currentIdx = Math.max(
      0,
      displayWorkspaceRepos.findIndex((r) => r.repo.root === repoRoot),
    )
    setRepoSelectedIndex(currentIdx)
    setOverlay({ kind: "repo-picker" })
    setLoadingRepos(true)
    try {
      await refreshWorkspaceRepos()
    } finally {
      setLoadingRepos(false)
    }
  }, [blurInputs, displayWorkspaceRepos, refreshWorkspaceRepos, repoRoot, setOverlay])

  const filteredThemes = useMemo(() => {
    const q = themeQuery.trim().toLowerCase()
    return q ? THEME_NAMES.filter((n) => n.toLowerCase().includes(q)) : THEME_NAMES
  }, [themeQuery])

  const openThemePicker = useCallback(() => {
    const idx = Math.max(0, THEME_NAMES.indexOf(themeName))
    setThemeQuery("")
    setThemeSelectedIndex(idx)
    setOverlay({ kind: "theme-picker", previousTheme: themeName })
  }, [setOverlay, themeName])

  const handleThemeQueryChange = useCallback((q: string) => {
    setThemeQuery(q)
    setThemeSelectedIndex(0)
    const match = THEME_NAMES.find((n) => n.toLowerCase().includes(q.trim().toLowerCase()))
    if (match) setThemeName(match)
  }, [])

  const handleSelectTheme = useCallback(
    (chosen: string) => {
      setThemeName(chosen)
      saveUserConfig({ themeName: chosen })
      setOverlay(null)
      showToast(`Theme: ${chosen} (${themeMode})`)
    },
    [setOverlay, showToast, themeMode],
  )

  const toggleThemeMode = useCallback(() => {
    setThemeMode((m) => {
      const next = m === "dark" ? "light" : "dark"
      saveUserConfig({ themeMode: next })
      return next
    })
  }, [])

  const toggleNerdIcons = useCallback(() => {
    if (!supportsNerdFonts) return
    setNerdIcons((prev) => {
      const next = !prev
      const current = loadUserConfig()
      saveUserConfig({
        nerdIconsByTerm: { ...current.nerdIconsByTerm, [getTerminalKey()]: next },
      })
      showToast(next ? "Icons: Nerd Font enabled" : "Icons: Unicode fallback enabled")
      return next
    })
  }, [showToast, supportsNerdFonts])

  const filteredCommands = useMemo(
    () => filterCommands(commandQuery),
    [commandQuery],
  )

  useEffect(() => {
    if (commandSelectedIndex >= filteredCommands.length) {
      setCommandSelectedIndex(Math.max(0, filteredCommands.length - 1))
    }
  }, [commandSelectedIndex, filteredCommands.length])

  const openCommandPalette = useCallback(() => {
    blurInputs()
    setCommandQuery("")
    setCommandSelectedIndex(0)
    setOverlay({ kind: "help" })
  }, [blurInputs, setOverlay])

  const commandContext = useMemo<ExecuteCommandContext>(
    () => ({
      setOverlay, termHeight, termWidth, sidebarVisible, sidebarWidth, focusPane,
      setFocusPane, diffScrollRef, moveSidebarSelection, jumpHunk, toggleViewMode,
      toggleWrapMode, toggleDiffView, toggleSidebar, activeEntry, handleToggleStage,
      handleStageAll, handleUnstageAll, sourceMode, showToast, hunkCount, patchTruncated,
      handleOpenChunkMenu, handleUndoChunk, focusCommit, openRefPicker, openRepoPicker,
      openThemePicker, openStashPicker, openBranchPicker, quitStashMode, openCommitGraph, toggleCommitGraphLayout, openPanels, toggleStashLayout, handleRefresh, setSidebarOverride, setFilterOpen, toggleThemeMode,
      toggleNerdIcons, conflict, onExit, handleOpenEditor, handleRevealFile,
    }),
    [
      activeEntry, conflict, diffScrollRef, focusCommit, focusPane, handleOpenChunkMenu,
      handleRefresh, handleStageAll, handleToggleStage, handleUndoChunk, handleUnstageAll,
      hunkCount, jumpHunk, moveSidebarSelection, onExit, openRefPicker, openRepoPicker,
      openThemePicker, openStashPicker, openBranchPicker, quitStashMode, openCommitGraph, toggleCommitGraphLayout, openPanels, toggleStashLayout, patchTruncated, setFilterOpen, setFocusPane, setOverlay,
      setSidebarOverride, showToast, sidebarVisible, sidebarWidth, sourceMode, termHeight,
      termWidth, toggleDiffView, toggleNerdIcons, toggleSidebar, toggleThemeMode,
      toggleViewMode, toggleWrapMode, handleOpenEditor, handleRevealFile,
    ],
  )

  const executeCommand = useCallback(
    (id: CommandId) => runCommand(commandContext, id),
    [commandContext],
  )

  return {
    theme,
    syntaxStyle,
    themeName,
    themeMode,
    nerdIcons,
    setThemeName,
    filteredThemes,
    themeQuery,
    themeSelectedIndex,
    setThemeSelectedIndex,
    openThemePicker,
    handleThemeQueryChange,
    handleSelectTheme,
    toggleThemeMode,
    toggleNerdIcons,
    loadingRefs,
    refOptions,
    refQuery,
    setRefQuery,
    refSelectedIndex,
    setRefSelectedIndex,
    openRefPicker,
    handleSelectRefOption,
    filteredWorkspaceRepos,
    repoQuery,
    setRepoQuery,
    repoSelectedIndex,
    setRepoSelectedIndex,
    loadingRepos,
    openRepoPicker,
    commandQuery,
    setCommandQuery,
    commandSelectedIndex,
    setCommandSelectedIndex,
    filteredCommands,
    openCommandPalette,
    executeCommand,
  }
}
