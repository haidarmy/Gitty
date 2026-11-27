import { type DiffRenderable, type ScrollBoxRenderable } from "@opentui/core"
import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react"
import { basename } from "node:path"
import { watch, type FSWatcher } from "node:fs"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { DiffPane } from "./components/DiffPane"
import {
  ChunkContextMenu,
  CommandPaletteModal,
  DiscardConfirmModal,
  RefPickerModal,
  ThemePickerModal,
  RepoPickerModal,
  filterCommands,
  filterWorkspaceRepos,
  buildRefPickerOptions,
  type CommandId,
  type CommandItem,
  type RefPickerOption,
  FileContextMenu,
  getChunkContextMenuItems,
  getFileContextMenuItems,
  type FileContextMenuActionId,
} from "./components/Overlays"
import { Sidebar } from "./components/Sidebar"
import {
  commitChanges,
  discardFile,
  loadFilePatch,
  loadRefFiles,
  loadRefs,
  loadWorkingFiles,
  loadWorkspaceRepos,
  revertChunk,
  stageAll,
  stageChunk,
  stageFile,
  shouldHandleWatchEvent,
  unstageAll,
  unstageChunk,
  unstageFile,
  type DiffSource,
  type FileSection,
  type GitFileEntry,
  type GitRefItem,
  type PatchResult,
  type RepoContext,
  type WorkspaceRepo,
} from "./git"
import {
  detectNerdFontSupport,
  loadUserConfig,
  saveUserConfig,
} from "./icons"
import {
  DEFAULT_THEME_NAME,
  THEME_NAMES,
  createSyntaxStyle,
  getTheme,
  type ThemeMode,
} from "./theme"
import {
  buildSidebarRows,
  computeDiffChunks,
  computeHunkOffsets,
  computePatchStats,
  findChunkAtRow,
  findNextSelectableIndex,
  type DiffChunk,
  type SidebarRow,
  type SidebarViewMode,
} from "./tree"
const MIN_SPLIT_WIDTH = 100
const AUTO_HIDE_SIDEBAR_WIDTH = 80

export interface AppProps {
  repo: RepoContext
  initialSource?: DiffSource
  initialTheme?: ThemeMode
  initialThemeName?: string
  onExit: () => void
}

type OverlayState =
  | null
  | { kind: "help" }
  | { kind: "ref-picker" }
  | { kind: "repo-picker" }
  | { kind: "theme-picker"; previousTheme: string }
  | { kind: "discard"; entry: GitFileEntry; chunk?: DiffChunk }
  | { kind: "context-menu"; entry: GitFileEntry; x: number; y: number; selectedIndex: number }
  | { kind: "chunk-menu"; entry: GitFileEntry; chunk: DiffChunk; x: number; y: number; selectedIndex: number }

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
  const savedConfig = useMemo(() => loadUserConfig(), [])
  const [themeName, setThemeName] = useState<string>(
    initialThemeName ?? savedConfig.themeName ?? DEFAULT_THEME_NAME,
  )
  const [themeMode, setThemeMode] = useState<ThemeMode>(
    initialTheme ?? savedConfig.themeMode ?? "dark",
  )
  const [nerdIcons, setNerdIcons] = useState<boolean>(
    () => savedConfig.nerdIcons ?? detectNerdFontSupport(),
  )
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

  const [source, setSource] = useState<DiffSource>(initialSource ?? { mode: "working" })
  const [files, setFiles] = useState<GitFileEntry[]>([])
  const [loadingFiles, setLoadingFiles] = useState<boolean>(true)
  const [selectedRowId, setSelectedRowId] = useState<string | undefined>(undefined)
  const [activeEntry, setActiveEntry] = useState<GitFileEntry | undefined>(undefined)

  const [patch, setPatch] = useState<PatchResult | undefined>(undefined)
  const [loadingPatch, setLoadingPatch] = useState<boolean>(false)
  const [patchError, setPatchError] = useState<string | undefined>(undefined)
  const [patchReloadTick, setPatchReloadTick] = useState<number>(0)

  const [focusPane, setFocusPane] = useState<"sidebar" | "diff">("sidebar")
  const [sidebarOverride, setSidebarOverride] = useState<boolean | null>(null)
  const sidebarVisible = sidebarOverride ?? termWidth >= AUTO_HIDE_SIDEBAR_WIDTH
  const [sidebarViewMode, setSidebarViewMode] = useState<SidebarViewMode>("tree")
  const [collapsedSections, setCollapsedSections] = useState<Set<FileSection>>(() => new Set())
  const [collapsedDirs, setCollapsedDirs] = useState<Set<string>>(() => new Set())

  const [filterOpen, setFilterOpen] = useState<boolean>(false)
  const [filterQuery, setFilterQuery] = useState<string>("")
  const [commitFocused, setCommitFocused] = useState<boolean>(false)
  const [commitMessage, setCommitMessage] = useState<string>("")
  const [hasCommits, setHasCommits] = useState<boolean>(repo.hasCommits)

  const [diffView, setDiffView] = useState<"split" | "unified">("split")
  const [wrapMode, setWrapMode] = useState<"none" | "char">("none")
  const [hunkIndex, setHunkIndex] = useState<number>(0)

  const [overlay, setOverlay] = useState<OverlayState>(null)
  const [refs, setRefs] = useState<GitRefItem[]>([])
  const [loadingRefs, setLoadingRefs] = useState<boolean>(false)
  const [refQuery, setRefQuery] = useState<string>("")
  const [refSelectedIndex, setRefSelectedIndex] = useState<number>(0)

  const [workspaceRepos, setWorkspaceRepos] = useState<WorkspaceRepo[]>(() => [
    {
      repo: initialRepo,
      label: basename(initialRepo.root) || initialRepo.root,
      kind: "root",
      changedCount: 0,
    },
  ])
  const [loadingRepos, setLoadingRepos] = useState<boolean>(false)
  const [repoQuery, setRepoQuery] = useState<string>("")
  const [repoSelectedIndex, setRepoSelectedIndex] = useState<number>(0)
  const [toast, setToast] = useState<{ text: string; kind: "info" | "error" } | null>(null)

  const diffScrollRef = useRef<ScrollBoxRenderable | null>(null)
  const diffRef = useRef<DiffRenderable | null>(null)
  const filesReqIdRef = useRef<number>(0)
  const patchReqIdRef = useRef<number>(0)
  const loadedPatchKeyRef = useRef<string | undefined>(undefined)
  const activeEntryRef = useRef<GitFileEntry | undefined>(undefined)
  activeEntryRef.current = activeEntry
  const selectedRowIdRef = useRef<string | undefined>(undefined)
  selectedRowIdRef.current = selectedRowId
  const chunkUndoStackRef = useRef<
    Array<{ action: "stage" | "unstage"; entry: GitFileEntry; chunkIndex: number; patch: string }>
  >([])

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

  const sidebarWidth = sidebarVisible
    ? Math.min(42, Math.max(26, Math.floor(termWidth * 0.28)))
    : 0
  const diffPaneWidth = Math.max(20, termWidth - sidebarWidth)
  const canSplit = diffPaneWidth >= MIN_SPLIT_WIDTH

  const rows = useMemo(
    () =>
      buildSidebarRows(files, {
        mode: source.mode,
        viewMode: sidebarViewMode,
        query: filterQuery,
        collapsedSections,
        collapsedDirs,
      }),
    [files, source.mode, sidebarViewMode, filterQuery, collapsedSections, collapsedDirs],
  )

  const refreshFiles = useCallback(
    async (preserveSelection = true, targetSource: DiffSource = source, silent = false, preferredId?: string) => {
      const reqId = ++filesReqIdRef.current
      if (!silent) {
        setLoadingFiles(true)
      }
      try {
        const loaded =
          targetSource.mode === "working"
            ? await loadWorkingFiles(repo.root)
            : await loadRefFiles(repo.root, targetSource)
        if (reqId !== filesReqIdRef.current) return
        setFiles(loaded)

        const prevEntry = preserveSelection ? activeEntryRef.current : undefined
        const prevRowId = preserveSelection ? selectedRowIdRef.current : undefined

        let nextActive: GitFileEntry | undefined
        if (preferredId) {
          nextActive = loaded.find((f) => f.id === preferredId)
        }
        if (!nextActive && prevEntry) {
          nextActive =
            loaded.find((f) => f.id === prevEntry.id) ??
            loaded.find((f) => f.section === prevEntry.section) ??
            loaded.find((f) => f.path === prevEntry.path) ??
            loaded[0]
        } else if (!nextActive) {
          nextActive = loaded[0]
        }

        setActiveEntry(nextActive)
        if (!preferredId && prevRowId && (prevRowId.startsWith("section:") || prevRowId.startsWith("dir:"))) {
          setSelectedRowId(prevRowId)
        } else {
          setSelectedRowId(nextActive?.id)
        }
      } catch (err) {
        if (reqId !== filesReqIdRef.current) return
        showToast(err instanceof Error ? err.message : String(err), "error")
      } finally {
        if (!silent && reqId === filesReqIdRef.current) {
          setLoadingFiles(false)
        }
      }
    },
    [repo.root, showToast, source],
  )

  useEffect(() => {
    void refreshFiles(false, source)
  }, [source, refreshFiles])

  const reposReqRef = useRef<Promise<void> | null>(null)
  const refreshWorkspaceRepos = useCallback(async () => {
    if (reposReqRef.current) return reposReqRef.current
    const task = (async () => {
      try {
        const loaded = await loadWorkspaceRepos(repo.root)
        setWorkspaceRepos(loaded)
      } catch {
        // Keep existing workspace repo list on transient git failure
      } finally {
        reposReqRef.current = null
      }
    })()
    reposReqRef.current = task
    return task
  }, [repo.root])

  useEffect(() => {
    void refreshWorkspaceRepos()
  }, [refreshWorkspaceRepos])

  const watchRoot = workspaceRepos[0]?.repo.root ?? repo.root
  // Watch repo root for external file edits and git index/HEAD changes
  useEffect(() => {
    if (source.mode !== "working") return
    let closed = false
    let debounceTimer: ReturnType<typeof setTimeout> | undefined
    let pollTimer: ReturnType<typeof setInterval> | undefined
    let watcher: FSWatcher | undefined
    let inFlight = false
    let pending = false

    const runRefresh = async () => {
      if (closed) return
      if (inFlight) {
        pending = true
        return
      }
      inFlight = true
      try {
        await Promise.all([refreshFiles(true, source, true), refreshWorkspaceRepos()])
        if (!closed) {
          setPatchReloadTick((t) => t + 1)
        }
      } finally {
        inFlight = false
        if (pending && !closed) {
          pending = false
          scheduleRefresh()
        }
      }
    }

    const scheduleRefresh = () => {
      if (closed) return
      clearTimeout(debounceTimer)
      debounceTimer = setTimeout(() => {
        debounceTimer = undefined
        void runRefresh()
      }, 150)
    }

    try {
      watcher = watch(watchRoot, { recursive: true }, (_eventType, filename) => {
        if (closed) return
        const name = typeof filename === "string" ? filename : filename ? String(filename) : null
        if (!shouldHandleWatchEvent(name)) return
        scheduleRefresh()
      })
      watcher.on("error", () => {
        // Keep TUI alive if watcher hits transient FS error
      })
    } catch {
      // ponytail: fallback poll when OS/FS lacks recursive fs.watch support
      pollTimer = setInterval(() => {
        void runRefresh()
      }, 2000)
    }

    return () => {
      closed = true
      clearTimeout(debounceTimer)
      clearInterval(pollTimer)
      watcher?.close()
    }
  }, [watchRoot, source, refreshFiles, refreshWorkspaceRepos])

  // Keep selection valid when filtering or collapsing rows
  useEffect(() => {
    if (rows.length === 0) {
      return
    }
    if (!selectedRowId || !rows.some((r) => r.id === selectedRowId)) {
      const firstFile = rows.find((r): r is Extract<SidebarRow, { kind: "file" }> => r.kind === "file")
      const fallback = firstFile ?? rows[0]
      setSelectedRowId(fallback?.id)
      if (firstFile) {
        setActiveEntry(firstFile.entry)
      }
    }
  }, [rows, selectedRowId])

  // Load patch whenever activeEntry or source changes
  useEffect(() => {
    if (!activeEntry) {
      loadedPatchKeyRef.current = undefined
      setPatch(undefined)
      setPatchError(undefined)
      setLoadingPatch(false)
      setHunkIndex(0)
      return
    }

    const sourceKey = source.mode === "working" ? "working" : source.range
    const nextKey = `${sourceKey}:${activeEntry.id}`
    const isNewTarget = loadedPatchKeyRef.current !== nextKey
    if (isNewTarget) {
      loadedPatchKeyRef.current = nextKey
      setPatch(undefined)
      setHunkIndex(0)
      diffScrollRef.current?.scrollTo(0)
    }

    const reqId = ++patchReqIdRef.current
    if (isNewTarget) {
      setLoadingPatch(true)
    }
    setPatchError(undefined)

    loadFilePatch(repo.root, activeEntry, source)
      .then((res) => {
        if (reqId !== patchReqIdRef.current) return
        setPatch(res)
        const nextOffsets = computeHunkOffsets(
          res.patch,
          diffView === "split" && canSplit ? "split" : "unified",
        )
        if (isNewTarget) {
          if (nextOffsets.length > 0) {
            diffScrollRef.current?.scrollTo(nextOffsets[0]!)
          }
        } else {
          setHunkIndex((prev) =>
            nextOffsets.length === 0 ? 0 : Math.min(prev, nextOffsets.length - 1),
          )
        }
      })
      .catch((err) => {
        if (reqId !== patchReqIdRef.current) return
        setPatchError(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        if (reqId === patchReqIdRef.current) {
          setLoadingPatch(false)
        }
      })
  }, [repo.root, activeEntry, source, patchReloadTick])

  const effectiveDiffView = diffView === "split" && canSplit ? "split" : "unified"
  const diffChunks = useMemo(
    () => (patch?.patch ? computeDiffChunks(patch.patch, effectiveDiffView) : []),
    [patch, effectiveDiffView],
  )
  const hunkOffsets = useMemo(() => diffChunks.map((c) => c.scrollRow), [diffChunks])
  const hunkCount = diffChunks.length
  const jumpHunk = useCallback(
    (delta: 1 | -1) => {
      const offsets =
        hunkOffsets.length > 0
          ? hunkOffsets
          : (diffRef.current?.getHunkRowOffsets() ?? [])
      if (offsets.length === 0) return
      const targetIdx = (hunkIndex + delta + offsets.length) % offsets.length
      setHunkIndex(targetIdx)
      diffScrollRef.current?.scrollTo(offsets[targetIdx]!)
    },
    [hunkIndex, hunkOffsets],
  )

  const toggleSectionCollapse = useCallback((section: FileSection) => {
    setCollapsedSections((prev) => {
      const next = new Set(prev)
      if (next.has(section)) next.delete(section)
      else next.add(section)
      return next
    })
  }, [])

  const toggleDirCollapse = useCallback((section: FileSection, dirPath: string) => {
    const key = `${section}:${dirPath}`
    setCollapsedDirs((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }, [])

  const handleSelectRow = useCallback(
    (row: SidebarRow) => {
      blurInputs()
      setSelectedRowId(row.id)
      setFocusPane("sidebar")
      if (row.kind === "section") {
        toggleSectionCollapse(row.section)
      } else if (row.kind === "dir") {
        toggleDirCollapse(row.section, row.dirPath)
      } else {
        setActiveEntry(row.entry)
      }
    },
    [blurInputs, toggleDirCollapse, toggleSectionCollapse],
  )

  const moveSidebarSelection = useCallback(
    (delta: 1 | -1) => {
      if (rows.length === 0) return
      const curIdx = rows.findIndex((r) => r.id === selectedRowId)
      const nextIdx = findNextSelectableIndex(rows, curIdx, delta)
      const nextRow = rows[nextIdx]
      if (!nextRow) return
      setSelectedRowId(nextRow.id)
      if (nextRow.kind === "file") {
        setActiveEntry(nextRow.entry)
      }
    },
    [rows, selectedRowId],
  )

  const handleToggleStage = useCallback(
    async (entry: GitFileEntry) => {
      blurInputs()
      if (source.mode !== "working") {
        showToast("Staging only available in Working Tree mode", "error")
        return
      }
      try {
        if (entry.section === "staged") {
          await unstageFile(repo.root, entry.path, hasCommits)
          showToast(`Unstaged ${entry.path}`)
        } else {
          await stageFile(repo.root, entry.path)
          showToast(`Staged ${entry.path}`)
        }
        await refreshFiles(true)
        setPatchReloadTick((t) => t + 1)
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err), "error")
      }
    },
    [blurInputs, hasCommits, refreshFiles, repo.root, showToast, source.mode],
  )

  const handleConfirmDiscard = useCallback(async () => {
    if (overlay?.kind !== "discard") return
    const target = overlay.entry
    const chunk = overlay.chunk
    setOverlay(null)
    try {
      if (chunk) {
        await revertChunk(repo.root, target, chunk.patch)
        showToast(
          target.section === "untracked"
            ? `Deleted ${target.path}`
            : `Reverted chunk ${chunk.index + 1} in ${target.path}`,
        )
      } else {
        await discardFile(repo.root, target)
        showToast(
          target.section === "untracked"
            ? `Deleted ${target.path}`
            : `Discarded changes in ${target.path}`,
        )
      }
      await refreshFiles(true)
      setPatchReloadTick((t) => t + 1)
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error")
    }
  }, [overlay, refreshFiles, repo.root, showToast])

  const handleOpenContextMenu = useCallback(
    (entry: GitFileEntry, x: number, y: number) => {
      blurInputs()
      if (source.mode !== "working") return
      setOverlay({ kind: "context-menu", entry, x, y, selectedIndex: 0 })
    },
    [blurInputs, source.mode],
  )

  const handleContextMenuAction = useCallback(
    (entry: GitFileEntry, action: FileContextMenuActionId) => {
      if (action === "discard") {
        setOverlay({ kind: "discard", entry })
        return
      }
      setOverlay(null)
      void handleToggleStage(entry)
    },
    [handleToggleStage],
  )

  const handleOpenChunkMenu = useCallback(
    (x: number, y: number, targetChunk?: DiffChunk) => {
      blurInputs()
      if (source.mode !== "working" || !activeEntry || loadingPatch || !patch || patch.truncated) {
        return
      }
      const chunk = targetChunk ?? diffChunks[Math.min(hunkIndex, Math.max(0, diffChunks.length - 1))]
      if (!chunk) return
      setHunkIndex(chunk.index)
      setOverlay({ kind: "chunk-menu", entry: activeEntry, chunk, x, y, selectedIndex: 0 })
    },
    [activeEntry, blurInputs, diffChunks, hunkIndex, loadingPatch, patch, source.mode],
  )

  const handleChunkContextMenu = useCallback(
    (diffRow: number, x: number, y: number) => {
      const chunk = findChunkAtRow(diffChunks, diffRow)
      if (!chunk) return
      setFocusPane("diff")
      handleOpenChunkMenu(x, y, chunk)
    },
    [diffChunks, handleOpenChunkMenu],
  )

  const handleChunkMenuAction = useCallback(
    async (entry: GitFileEntry, chunk: DiffChunk, action: FileContextMenuActionId) => {
      if (action === "discard") {
        setOverlay({ kind: "discard", entry, chunk })
        return
      }
      setOverlay(null)
      if (source.mode !== "working") {
        showToast("Chunk staging only available in Working Tree mode", "error")
        return
      }
      try {
        if (action === "unstage") {
          await unstageChunk(repo.root, entry, chunk.patch, hasCommits)
          if (chunkUndoStackRef.current.length >= 50) chunkUndoStackRef.current.shift()
          chunkUndoStackRef.current.push({
            action: "unstage",
            entry,
            chunkIndex: chunk.index,
            patch: chunk.patch,
          })
          showToast(`Unstaged chunk ${chunk.index + 1} in ${entry.path}`)
        } else {
          await stageChunk(repo.root, entry, chunk.patch)
          if (chunkUndoStackRef.current.length >= 50) chunkUndoStackRef.current.shift()
          chunkUndoStackRef.current.push({
            action: "stage",
            entry,
            chunkIndex: chunk.index,
            patch: chunk.patch,
          })
          showToast(`Staged chunk ${chunk.index + 1} in ${entry.path}`)
        }
        await refreshFiles(true)
        setPatchReloadTick((t) => t + 1)
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err), "error")
      }
    },
    [hasCommits, refreshFiles, repo.root, showToast, source.mode],
  )

  const handleUndoChunk = useCallback(async () => {
    if (source.mode !== "working") {
      showToast("Undo only available in Working Tree mode", "error")
      return
    }
    const last = chunkUndoStackRef.current.pop()
    if (!last) {
      showToast("Nothing to undo")
      return
    }
    try {
      const targetSection: FileSection =
        last.action === "stage" ? last.entry.section : "staged"
      if (last.action === "stage") {
        if (last.entry.section === "untracked") {
          await unstageFile(repo.root, last.entry.path, hasCommits)
        } else {
          await unstageChunk(
            repo.root,
            { ...last.entry, section: "staged" },
            last.patch,
            hasCommits,
          )
        }
        showToast(`Undid stage of chunk ${last.chunkIndex + 1} in ${last.entry.path}`)
      } else {
        await stageChunk(repo.root, { ...last.entry, section: "changes" }, last.patch)
        showToast(`Undid unstage of chunk ${last.chunkIndex + 1} in ${last.entry.path}`)
      }
      await refreshFiles(true, source, false, `${targetSection}:${last.entry.path}`)
      setPatchReloadTick((t) => t + 1)
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error")
    }
  }, [hasCommits, refreshFiles, repo.root, showToast, source.mode])

  const stagedCount = useMemo(
    () => files.filter((f) => f.section === "staged").length,
    [files],
  )

  const handleCommit = useCallback(async () => {
    if (source.mode !== "working") {
      showToast("Commit only available in Working Tree mode", "error")
      return
    }
    const msg = commitMessage.trim()
    if (!msg) {
      if (!sidebarVisible) setSidebarOverride(true)
      setFilterOpen(false)
      setFocusPane("sidebar")
      setCommitFocused(true)
      showToast("Enter a commit message", "error")
      return
    }
    if (stagedCount === 0) {
      showToast("No staged changes to commit", "error")
      return
    }
    try {
      await commitChanges(repo.root, msg)
      setHasCommits(true)
      setCommitMessage("")
      setCommitFocused(false)
      chunkUndoStackRef.current = []
      await refreshFiles(false)
      setPatchReloadTick((t) => t + 1)
      showToast(`Committed: ${msg}`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error")
    }
  }, [commitMessage, refreshFiles, repo.root, showToast, sidebarVisible, source.mode, stagedCount])

  const openRefPicker = useCallback(async () => {
    setOverlay({ kind: "ref-picker" })
    setRefQuery("")
    setRefSelectedIndex(0)
    setLoadingRefs(true)
    try {
      const loaded = await loadRefs(repo.root)
      setRefs(loaded)
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error")
    } finally {
      setLoadingRefs(false)
    }
  }, [repo.root, showToast])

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
          ? "Switched to Working Tree"
          : `Comparing ${opt.source.label}`,
      )
    },
    [showToast],
  )

  const displayWorkspaceRepos = useMemo(() => {
    const activeCount = new Set(files.map((f) => f.path)).size
    return workspaceRepos.map((item) =>
      item.repo.root === repo.root ? { ...item, changedCount: activeCount } : item,
    )
  }, [files, repo.root, workspaceRepos])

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
      displayWorkspaceRepos.findIndex((r) => r.repo.root === repo.root),
    )
    setRepoSelectedIndex(currentIdx)
    setOverlay({ kind: "repo-picker" })
    setLoadingRepos(true)
    try {
      await refreshWorkspaceRepos()
    } finally {
      setLoadingRepos(false)
    }
  }, [blurInputs, displayWorkspaceRepos, refreshWorkspaceRepos, repo.root])

  const handleSelectRepo = useCallback(
    (item: WorkspaceRepo) => {
      setOverlay(null)
      if (item.repo.root === repo.root) {
        return
      }
      blurInputs()
      loadedPatchKeyRef.current = undefined
      activeEntryRef.current = undefined
      selectedRowIdRef.current = undefined
      chunkUndoStackRef.current = []
      setPatch(undefined)
      setActiveEntry(undefined)
      setSelectedRowId(undefined)
      setCommitMessage("")
      setFilterQuery("")
      setCollapsedDirs(new Set())
      setSource({ mode: "working" })
      setHasCommits(item.repo.hasCommits)
      setRepo(item.repo)
      showToast(
        item.kind === "submodule"
          ? `Switched to submodule ${item.label}`
          : `Switched to ${item.label}`,
      )
    },
    [blurInputs, repo.root, showToast],
  )

  const filteredThemes = useMemo(() => {
    const q = themeQuery.trim().toLowerCase()
    return q ? THEME_NAMES.filter((n) => n.toLowerCase().includes(q)) : THEME_NAMES
  }, [themeQuery])

  const openThemePicker = useCallback(() => {
    const idx = Math.max(0, THEME_NAMES.indexOf(themeName))
    setThemeQuery("")
    setThemeSelectedIndex(idx)
    setOverlay({ kind: "theme-picker", previousTheme: themeName })
  }, [themeName])

  const handleToggleDiffView = useCallback(() => {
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

  const filteredCommands = useMemo(() => filterCommands(commandQuery), [commandQuery])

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
  }, [blurInputs])

  const executeCommand = useCallback(
    (id: CommandId) => {
      setOverlay(null)
      const bodyHeight = Math.max(4, termHeight - 4)
      switch (id) {
        case "nav-down":
          if (focusPane === "sidebar" && sidebarVisible) moveSidebarSelection(1)
          else diffScrollRef.current?.scrollBy(1)
          return
        case "nav-up":
          if (focusPane === "sidebar" && sidebarVisible) moveSidebarSelection(-1)
          else diffScrollRef.current?.scrollBy(-1)
          return
        case "focus-pane":
          setFocusPane((p) => (!sidebarVisible ? "diff" : p === "sidebar" ? "diff" : "sidebar"))
          return
        case "hunk-next":
          jumpHunk(1)
          return
        case "hunk-prev":
          jumpHunk(-1)
          return
        case "scroll-half-down":
          diffScrollRef.current?.scrollBy(Math.max(1, Math.floor(bodyHeight / 2)))
          return
        case "scroll-half-up":
          diffScrollRef.current?.scrollBy(-Math.max(1, Math.floor(bodyHeight / 2)))
          return
        case "scroll-top":
          diffScrollRef.current?.scrollTo(0)
          return
        case "scroll-bottom":
          diffScrollRef.current?.scrollTo(Infinity)
          return
        case "stage-toggle":
          if (activeEntry) void handleToggleStage(activeEntry)
          return
        case "stage-all":
          if (source.mode !== "working") {
            showToast("Staging only available in Working Tree mode", "error")
            return
          }
          void stageAll(repo.root)
            .then(async () => {
              await refreshFiles(true)
              setPatchReloadTick((t) => t + 1)
              showToast("Staged all changes")
            })
            .catch((err) => showToast(err instanceof Error ? err.message : String(err), "error"))
          return
        case "unstage-all":
          if (source.mode !== "working") {
            showToast("Unstaging only available in Working Tree mode", "error")
            return
          }
          void unstageAll(repo.root, hasCommits)
            .then(async () => {
              await refreshFiles(true)
              setPatchReloadTick((t) => t + 1)
              showToast("Unstaged all changes")
            })
            .catch((err) => showToast(err instanceof Error ? err.message : String(err), "error"))
          return
        case "discard":
          if (source.mode !== "working") {
            showToast("Discard only available in Working Tree mode", "error")
            return
          }
          if (!activeEntry) return
          if (activeEntry.section === "staged") {
            showToast("Unstage first before discarding", "error")
            return
          }
          setOverlay({ kind: "discard", entry: activeEntry })
          return
        case "chunk-menu":
          if (source.mode !== "working" || !activeEntry || hunkCount === 0 || patch?.truncated) return
          handleOpenChunkMenu(Math.max(sidebarVisible ? sidebarWidth + 2 : 2, termWidth - 38), 2)
          return
        case "undo-chunk":
          void handleUndoChunk()
          return
        case "focus-commit":
          if (source.mode !== "working") {
            showToast("Commit only available in Working Tree mode", "error")
            return
          }
          if (!sidebarVisible) setSidebarOverride(true)
          setFilterOpen(false)
          setFocusPane("sidebar")
          setCommitFocused(true)
          return
        case "compare-ref":
          void openRefPicker()
          return
        case "switch-repo":
          void openRepoPicker()
          return
        case "filter-files":
          if (!sidebarVisible) setSidebarOverride(true)
          setFocusPane("sidebar")
          setFilterOpen(true)
          return
        case "refresh":
          void refreshFiles(true)
          setPatchReloadTick((t) => t + 1)
          showToast("Refreshed git status")
          return
        case "toggle-view":
          handleToggleDiffView()
          return
        case "toggle-wrap":
          setWrapMode((w) => (w === "none" ? "char" : "none"))
          return
        case "toggle-tree":
          setSidebarViewMode((m) => (m === "tree" ? "list" : "tree"))
          return
        case "toggle-sidebar":
          setSidebarOverride((prev) => {
            const current = prev ?? termWidth >= AUTO_HIDE_SIDEBAR_WIDTH
            const next = !current
            if (!next) setFocusPane("diff")
            return next
          })
          return
        case "theme-picker":
          openThemePicker()
          return
        case "toggle-theme-mode":
          setThemeMode((m) => {
            const next = m === "dark" ? "light" : "dark"
            saveUserConfig({ themeMode: next })
            return next
          })
          return
        case "toggle-icons":
          setNerdIcons((prev) => {
            const next = !prev
            saveUserConfig({ nerdIcons: next })
            showToast(next ? "Icons: Nerd Font enabled" : "Icons: Unicode fallback enabled")
            return next
          })
          return
        case "quit":
          onExit()
          return
      }
    },
    [
      activeEntry,
      focusPane,
      handleOpenChunkMenu,
      handleToggleDiffView,
      handleToggleStage,
      handleUndoChunk,
      hasCommits,
      hunkCount,
      jumpHunk,
      moveSidebarSelection,
      onExit,
      openRefPicker,
      openRepoPicker,
      openThemePicker,
      patch?.truncated,
      refreshFiles,
      repo.root,
      showToast,
      sidebarVisible,
      sidebarWidth,
      source.mode,
      termHeight,
      termWidth,
    ],
  )

  useKeyboard((key) => {
    if (key.ctrl && key.name === "c") {
      key.preventDefault()
      onExit()
      return
    }

    if (overlay?.kind === "context-menu") {
      key.preventDefault()
      const items = getFileContextMenuItems(overlay.entry)
      if (key.name === "escape" || key.name === "q") {
        setOverlay(null)
        return
      }
      if (key.name === "up" || key.name === "k") {
        setOverlay({
          ...overlay,
          selectedIndex: (overlay.selectedIndex - 1 + items.length) % items.length,
        })
        return
      }
      if (key.name === "down" || key.name === "j") {
        setOverlay({
          ...overlay,
          selectedIndex: (overlay.selectedIndex + 1) % items.length,
        })
        return
      }
      if (key.name === "return" || key.name === "enter" || key.name === "space") {
        const chosen = items[overlay.selectedIndex]
        if (chosen) handleContextMenuAction(overlay.entry, chosen.id)
        return
      }
      if (key.name === "s") {
        const stageItem = items.find((i) => i.id === "stage" || i.id === "unstage")
        if (stageItem) handleContextMenuAction(overlay.entry, stageItem.id)
        return
      }
      if (key.name === "x" || key.name === "d") {
        const discardItem = items.find((i) => i.id === "discard")
        if (discardItem) handleContextMenuAction(overlay.entry, discardItem.id)
        return
      }
      return
    }

    if (overlay?.kind === "chunk-menu") {
      key.preventDefault()
      const items = getChunkContextMenuItems(overlay.entry)
      if (key.name === "escape" || key.name === "q") {
        setOverlay(null)
        return
      }
      if (key.name === "up" || key.name === "k") {
        setOverlay({
          ...overlay,
          selectedIndex: (overlay.selectedIndex - 1 + items.length) % items.length,
        })
        return
      }
      if (key.name === "down" || key.name === "j") {
        setOverlay({
          ...overlay,
          selectedIndex: (overlay.selectedIndex + 1) % items.length,
        })
        return
      }
      if (key.name === "return" || key.name === "enter" || key.name === "space") {
        const chosen = items[overlay.selectedIndex]
        if (chosen) void handleChunkMenuAction(overlay.entry, overlay.chunk, chosen.id)
        return
      }
      if (key.name === "s") {
        const stageItem = items.find((i) => i.id === "stage" || i.id === "unstage")
        if (stageItem) void handleChunkMenuAction(overlay.entry, overlay.chunk, stageItem.id)
        return
      }
      if (key.name === "x" || key.name === "d" || key.name === "r") {
        const discardItem = items.find((i) => i.id === "discard")
        if (discardItem) void handleChunkMenuAction(overlay.entry, overlay.chunk, discardItem.id)
        return
      }
      return
    }

    if (overlay?.kind === "discard") {
      key.preventDefault()
      if (key.name === "y" || key.name === "return" || key.name === "enter") {
        void handleConfirmDiscard()
      } else if (key.name === "n" || key.name === "escape") {
        setOverlay(null)
      }
      return
    }

    if (overlay?.kind === "help") {
      if (key.name === "escape") {
        key.preventDefault()
        setOverlay(null)
        return
      }
      if (key.name === "up" || key.name === "kpup") {
        key.preventDefault()
        setCommandSelectedIndex((idx) => Math.max(0, idx - 1))
        return
      }
      if (key.name === "down" || key.name === "kpdown") {
        key.preventDefault()
        setCommandSelectedIndex((idx) =>
          Math.min(Math.max(0, filteredCommands.length - 1), idx + 1),
        )
        return
      }
      if (key.name === "return" || key.name === "enter") {
        key.preventDefault()
        const chosen = filteredCommands[commandSelectedIndex]
        if (chosen) executeCommand(chosen.id)
        return
      }
      return
    }

    if (overlay?.kind === "ref-picker") {
      if (key.name === "escape") {
        key.preventDefault()
        setOverlay(null)
        return
      }
      if (key.name === "up") {
        key.preventDefault()
        setRefSelectedIndex((idx) => Math.max(0, idx - 1))
        return
      }
      if (key.name === "down") {
        key.preventDefault()
        setRefSelectedIndex((idx) => Math.min(Math.max(0, refOptions.length - 1), idx + 1))
        return
      }
      if (key.name === "return" || key.name === "enter") {
        key.preventDefault()
        const opt = refOptions[refSelectedIndex]
        if (opt) handleSelectRefOption(opt)
        return
      }
      return
    }

    if (overlay?.kind === "repo-picker") {
      if (key.name === "escape") {
        key.preventDefault()
        setOverlay(null)
        return
      }
      if (key.name === "up") {
        key.preventDefault()
        setRepoSelectedIndex((idx) => Math.max(0, idx - 1))
        return
      }
      if (key.name === "down") {
        key.preventDefault()
        setRepoSelectedIndex((idx) =>
          Math.min(Math.max(0, filteredWorkspaceRepos.length - 1), idx + 1),
        )
        return
      }
      if (key.name === "return" || key.name === "enter") {
        key.preventDefault()
        const chosen = filteredWorkspaceRepos[repoSelectedIndex]
        if (chosen) handleSelectRepo(chosen)
        return
      }
      return
    }

    if (overlay?.kind === "theme-picker") {
      if (key.name === "escape") {
        key.preventDefault()
        setThemeName(overlay.previousTheme)
        setOverlay(null)
        return
      }
      if (key.name === "up") {
        key.preventDefault()
        const nextIdx = Math.max(0, themeSelectedIndex - 1)
        setThemeSelectedIndex(nextIdx)
        const preview = filteredThemes[nextIdx]
        if (preview) setThemeName(preview)
        return
      }
      if (key.name === "down") {
        key.preventDefault()
        const nextIdx = Math.min(Math.max(0, filteredThemes.length - 1), themeSelectedIndex + 1)
        setThemeSelectedIndex(nextIdx)
        const preview = filteredThemes[nextIdx]
        if (preview) setThemeName(preview)
        return
      }
      if (key.name === "return" || key.name === "enter") {
        key.preventDefault()
        const chosen = filteredThemes[themeSelectedIndex]
        if (chosen) {
          setThemeName(chosen)
          saveUserConfig({ themeName: chosen })
          showToast(`Theme: ${chosen} (${themeMode})`)
        }
        setOverlay(null)
        return
      }
      return
    }

    if (filterOpen) {
      if (key.name === "escape") {
        key.preventDefault()
        if (filterQuery.length > 0) {
          setFilterQuery("")
        }
        blurInputs()
        return
      }
      if (key.name === "return" || key.name === "enter") {
        key.preventDefault()
        blurInputs()
        setFocusPane("sidebar")
        return
      }
      if (key.name === "up") {
        key.preventDefault()
        moveSidebarSelection(-1)
        return
      }
      if (key.name === "down") {
        key.preventDefault()
        moveSidebarSelection(1)
        return
      }
      return
    }

    if (commitFocused) {
      if (key.name === "escape" || key.name === "down" || key.name === "tab") {
        key.preventDefault()
        blurInputs()
        setFocusPane(key.name === "tab" ? "diff" : "sidebar")
      }
      return
    }

    const isShift = (ch: string) =>
      !key.ctrl &&
      !key.meta &&
      !key.super &&
      ((key.name.toLowerCase() === ch && key.shift) || key.sequence === ch.toUpperCase())
    const isPlain = (ch: string) =>
      !key.ctrl &&
      !key.meta &&
      !key.super &&
      key.name.toLowerCase() === ch &&
      !key.shift &&
      key.sequence !== ch.toUpperCase()

    if (
      key.name.toLowerCase() === "z" &&
      !key.shift &&
      (Boolean(key.super) || key.meta || key.ctrl)
    ) {
      key.preventDefault()
      void handleUndoChunk()
      return
    }
    if (isPlain("q")) {
      onExit()
      return
    }

    if (key.sequence === "?" || (key.name === "/" && key.shift)) {
      openCommandPalette()
      return
    }

    if (isPlain("t")) {
      setThemeMode((m) => {
        const next = m === "dark" ? "light" : "dark"
        saveUserConfig({ themeMode: next })
        return next
      })
      return
    }

    if (isPlain("p")) {
      openThemePicker()
      return
    }

    if (isPlain("i")) {
      setNerdIcons((prev) => {
        const next = !prev
        saveUserConfig({ nerdIcons: next })
        showToast(next ? "Icons: Nerd Font enabled" : "Icons: Unicode fallback enabled")
        return next
      })
      return
    }

    if (isShift("t")) {
      setSidebarViewMode((m) => (m === "tree" ? "list" : "tree"))
      return
    }

    if (isPlain("b")) {
      setSidebarOverride((prev) => {
        const current = prev ?? termWidth >= AUTO_HIDE_SIDEBAR_WIDTH
        const next = !current
        if (!next) setFocusPane("diff")
        return next
      })
      return
    }

    if (isPlain("v")) {
      handleToggleDiffView()
      return
    }

    if (isPlain("w")) {
      setWrapMode((w) => (w === "none" ? "char" : "none"))
      return
    }

    if (key.sequence === "/" && !key.ctrl && !key.meta) {
      key.preventDefault()
      if (!sidebarVisible) {
        setSidebarOverride(true)
      }
      setFocusPane("sidebar")
      setFilterOpen(true)
      return
    }

    if (isShift("c")) {
      if (source.mode !== "working") {
        showToast("Commit only available in Working Tree mode", "error")
        return
      }
      key.preventDefault()
      if (!sidebarVisible) {
        setSidebarOverride(true)
      }
      setFilterOpen(false)
      setFocusPane("sidebar")
      setCommitFocused(true)
      return
    }

    if (isPlain("c")) {
      void openRefPicker()
      return
    }

    if (isShift("r")) {
      void openRepoPicker()
      return
    }

    if (isPlain("r")) {
      void refreshFiles(true)
      setPatchReloadTick((t) => t + 1)
      showToast("Refreshed git status")
      return
    }

    if (key.name === "tab") {
      key.preventDefault()
      if (!sidebarVisible) {
        setFocusPane("diff")
      } else {
        setFocusPane((p) => (p === "sidebar" ? "diff" : "sidebar"))
      }
      return
    }

    if (key.sequence === "]" || isPlain("n")) {
      jumpHunk(1)
      return
    }

    if (key.sequence === "[" || isShift("n")) {
      jumpHunk(-1)
      return
    }

    if (isShift("s")) {
      if (source.mode !== "working") {
        showToast("Staging only available in Working Tree mode", "error")
        return
      }
      void stageAll(repo.root)
        .then(async () => {
          await refreshFiles(true)
          setPatchReloadTick((t) => t + 1)
          showToast("Staged all changes")
        })
        .catch((err) => showToast(err instanceof Error ? err.message : String(err), "error"))
      return
    }

    if (isShift("u")) {
      if (source.mode !== "working") {
        showToast("Unstaging only available in Working Tree mode", "error")
        return
      }
      void unstageAll(repo.root, hasCommits)
        .then(async () => {
          await refreshFiles(true)
          setPatchReloadTick((t) => t + 1)
          showToast("Unstaged all changes")
        })
        .catch((err) => showToast(err instanceof Error ? err.message : String(err), "error"))
      return
    }

    const currentRow = rows.find((r) => r.id === selectedRowId)

    if (isPlain("s") || (focusPane === "sidebar" && (key.name === "space" || key.sequence === " "))) {
      if (focusPane === "sidebar" && currentRow && currentRow.kind !== "file") {
        if (currentRow.kind === "section") toggleSectionCollapse(currentRow.section)
        else toggleDirCollapse(currentRow.section, currentRow.dirPath)
        return
      }
      if (activeEntry) {
        void handleToggleStage(activeEntry)
      }
      return
    }

    if (isPlain("x") || isPlain("d")) {
      if (source.mode !== "working") {
        showToast("Discard only available in Working Tree mode", "error")
        return
      }
      if (!activeEntry) return
      if (activeEntry.section === "staged") {
        showToast("Unstage first before discarding", "error")
        return
      }
      setOverlay({ kind: "discard", entry: activeEntry })
      return
    }

    if (isPlain("m")) {
      if (source.mode !== "working" || !activeEntry || hunkCount === 0 || patch?.truncated) {
        return
      }
      const menuX = Math.max(sidebarVisible ? sidebarWidth + 2 : 2, termWidth - 38)
      handleOpenChunkMenu(menuX, 2)
      return
    }

    if (focusPane === "sidebar" && sidebarVisible) {
      if (isPlain("j") || key.name === "down") {
        moveSidebarSelection(1)
        return
      }
      if (isPlain("k") || key.name === "up") {
        moveSidebarSelection(-1)
        return
      }
      if (key.name === "return" || key.name === "enter") {
        if (!currentRow) return
        if (currentRow.kind === "section") {
          toggleSectionCollapse(currentRow.section)
        } else if (currentRow.kind === "dir") {
          toggleDirCollapse(currentRow.section, currentRow.dirPath)
        } else {
          setActiveEntry(currentRow.entry)
          setFocusPane("diff")
        }
        return
      }
      if (isPlain("h") || key.name === "left") {
        if (!currentRow) return
        if (currentRow.kind === "section" && !currentRow.collapsed) {
          toggleSectionCollapse(currentRow.section)
        } else if (currentRow.kind === "dir" && !currentRow.collapsed) {
          toggleDirCollapse(currentRow.section, currentRow.dirPath)
        }
        return
      }
      if (isPlain("l") || key.name === "right") {
        if (!currentRow) return
        if (currentRow.kind === "section" && currentRow.collapsed) {
          toggleSectionCollapse(currentRow.section)
        } else if (currentRow.kind === "dir" && currentRow.collapsed) {
          toggleDirCollapse(currentRow.section, currentRow.dirPath)
        } else if (currentRow.kind === "file") {
          setFocusPane("diff")
        }
        return
      }
    } else {
      const bodyHeight = Math.max(4, termHeight - 4)
      if (isPlain("j") || key.name === "down") {
        diffScrollRef.current?.scrollBy(1)
        return
      }
      if (isPlain("k") || key.name === "up") {
        diffScrollRef.current?.scrollBy(-1)
        return
      }
      if (key.ctrl && key.name === "d") {
        diffScrollRef.current?.scrollBy(Math.max(1, Math.floor(bodyHeight / 2)))
        return
      }
      if (key.ctrl && key.name === "u") {
        diffScrollRef.current?.scrollBy(-Math.max(1, Math.floor(bodyHeight / 2)))
        return
      }
      if (key.name === "pagedown") {
        diffScrollRef.current?.scrollBy(bodyHeight)
        return
      }
      if (key.name === "pageup") {
        diffScrollRef.current?.scrollBy(-bodyHeight)
        return
      }
      if (isPlain("g")) {
        diffScrollRef.current?.scrollTo(0)
        return
      }
      if (isShift("g")) {
        diffScrollRef.current?.scrollTo(Infinity)
        return
      }
      if (isPlain("h") || key.name === "left") {
        if (sidebarVisible) {
          setFocusPane("sidebar")
        }
      }
    }
  })

  const stats = useMemo(() => computePatchStats(files), [files])
  const activeWorkspaceRepo = useMemo(
    () => displayWorkspaceRepos.find((r) => r.repo.root === repo.root),
    [displayWorkspaceRepos, repo.root],
  )
  const repoName = useMemo(() => {
    const base = basename(repo.root) || repo.root
    if (activeWorkspaceRepo?.kind === "submodule") {
      const rootLabel = displayWorkspaceRepos[0]?.label
      return rootLabel ? `${rootLabel}/${activeWorkspaceRepo.label}` : activeWorkspaceRepo.label
    }
    return activeWorkspaceRepo?.label ?? base
  }, [activeWorkspaceRepo, displayWorkspaceRepos, repo.root])

  return (
    <box
      width="100%"
      height="100%"
      flexDirection="column"
      backgroundColor={theme.background}
      onMouseDown={() => {
        if (!overlay) {
          blurInputs()
        }
      }}
    >
      {/* Top Header Bar */}
      <box
        height={1}
        flexShrink={0}
        flexDirection="row"
        justifyContent="space-between"
        paddingLeft={1}
        paddingRight={1}
        backgroundColor={theme.backgroundPanel}
      >
        <box flexDirection="row" gap={1}>
          <text fg={theme.primary}>
            <b>Gitty</b>
          </text>
          <text fg={theme.text} onMouseDown={() => void openRepoPicker()}>
            {repoName}
            {displayWorkspaceRepos.length > 1 ? " ▾" : ""}
          </text>
          {activeWorkspaceRepo?.kind === "submodule" ? (
            <text fg={theme.accent}>[submodule]</text>
          ) : null}
          <text fg={theme.secondary}>⎇ {repo.branch}</text>
          <text fg={source.mode === "working" ? theme.success : theme.accent}>
            [{source.mode === "working" ? "working" : source.label}]
          </text>
          {loadingFiles ? (
            <text fg={theme.textMuted}>syncing…</text>
          ) : (
            <text>
              <span fg={theme.textMuted}>{stats.files} files </span>
              <span fg={theme.diffAdded}>+{stats.additions}</span>{" "}
              <span fg={theme.diffRemoved}>-{stats.deletions}</span>
            </text>
          )}
        </box>

        <box flexDirection="row" gap={1}>
          <text fg={theme.textMuted} onMouseDown={handleToggleDiffView}>
            [{effectiveDiffView}]
          </text>
          <text fg={theme.primary} onMouseDown={openThemePicker}>
            [{themeName}]
          </text>
          <text
            fg={theme.accent}
            onMouseDown={() =>
              setThemeMode((m) => {
                const next = m === "dark" ? "light" : "dark"
                saveUserConfig({ themeMode: next })
                return next
              })
            }
          >
            [{themeMode}]
          </text>
        </box>
      </box>

      {/* Main Split Workspace */}
      <box flexGrow={1} minHeight={0} flexDirection="row">
        {sidebarVisible ? (
          <Sidebar
            width={sidebarWidth}
            rows={rows}
            selectedRowId={selectedRowId}
            activeFileId={activeEntry?.id}
            focused={focusPane === "sidebar" && !overlay}
            filterOpen={filterOpen}
            filterQuery={filterQuery}
            viewMode={sidebarViewMode}
            nerdIcons={nerdIcons}
            theme={theme}
            onFilterChange={setFilterQuery}
            onFilterSubmit={() => {
              blurInputs()
              setFocusPane("sidebar")
            }}
            onSelectRow={handleSelectRow}
            onToggleStage={(entry) => void handleToggleStage(entry)}
            onContextMenu={handleOpenContextMenu}
            onToggleViewMode={() =>
              setSidebarViewMode((m) => (m === "tree" ? "list" : "tree"))
            }
            showCommitBox={source.mode === "working"}
            commitMessage={commitMessage}
            commitFocused={commitFocused && !overlay && !filterOpen}
            stagedCount={stagedCount}
            onCommitMessageChange={setCommitMessage}
            onCommitSubmit={() => void handleCommit()}
            onFocusCommit={() => {
              setFilterOpen(false)
              setFocusPane("sidebar")
              setCommitFocused(true)
            }}
            onBlurCommit={() => setCommitFocused(false)}
            onFocusFilter={() => {
              setCommitFocused(false)
              setFocusPane("sidebar")
              setFilterOpen(true)
            }}
          />
        ) : null}

        <DiffPane
          entry={activeEntry}
          patch={patch}
          loading={loadingPatch}
          error={patchError}
          view={diffView}
          canSplit={canSplit}
          wrapMode={wrapMode}
          source={source}
          nerdIcons={nerdIcons}
          theme={theme}
          syntaxStyle={syntaxStyle}
          focused={focusPane === "diff" && !overlay}
          hunkIndex={hunkIndex}
          hunkCount={hunkCount}
          scrollRef={diffScrollRef}
          diffRef={diffRef}
          onToggleView={handleToggleDiffView}
          onOpenRefPicker={() => void openRefPicker()}
          onJumpHunk={jumpHunk}
          onOpenChunkMenu={(x, y) => handleOpenChunkMenu(x, y)}
          onChunkContextMenu={handleChunkContextMenu}
          onFocusDiff={() => {
            blurInputs()
            setFocusPane("diff")
          }}
        />
      </box>

      {/* Bottom Status Bar */}
      <box
        height={1}
        flexShrink={0}
        flexDirection="row"
        justifyContent="space-between"
        paddingLeft={1}
        paddingRight={1}
        backgroundColor={theme.backgroundPanel}
      >
        {toast ? (
          <text fg={toast.kind === "error" ? theme.error : theme.info}>
            <b>{toast.text}</b>
          </text>
        ) : (
          <box flexDirection="row" gap={2}>
            <text
              fg={theme.textMuted}
              onMouseDown={(event) => {
                event.stopPropagation()
                openCommandPalette()
              }}
            >
              [?] command
            </text>
            <text fg={theme.textMuted}>[z] zen</text>
            <text
              fg={theme.textMuted}
              onMouseDown={(event) => {
                event.stopPropagation()
                onExit()
              }}
            >
              [q] quit
            </text>
          </box>
        )}

        <text fg={theme.primary}>
          <b>{focusPane === "sidebar" ? "SIDEBAR" : "DIFF"}</b>
        </text>
      </box>


      {overlay?.kind === "context-menu" ? (
        <FileContextMenu
          entry={overlay.entry}
          x={overlay.x}
          y={overlay.y}
          selectedIndex={overlay.selectedIndex}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          onHoverIndex={(index) =>
            setOverlay((prev) =>
              prev?.kind === "context-menu" ? { ...prev, selectedIndex: index } : prev,
            )
          }
          onSelectAction={(action) => handleContextMenuAction(overlay.entry, action)}
          onClose={() => setOverlay(null)}
        />
      ) : null}
      {overlay?.kind === "chunk-menu" ? (
        <ChunkContextMenu
          entry={overlay.entry}
          chunk={overlay.chunk}
          totalChunks={Math.max(1, hunkCount)}
          x={overlay.x}
          y={overlay.y}
          selectedIndex={overlay.selectedIndex}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          onHoverIndex={(index) =>
            setOverlay((prev) =>
              prev?.kind === "chunk-menu" ? { ...prev, selectedIndex: index } : prev,
            )
          }
          onSelectAction={(action) => void handleChunkMenuAction(overlay.entry, overlay.chunk, action)}
          onClose={() => setOverlay(null)}
        />
      ) : null}
      {overlay?.kind === "discard" ? (
        <DiscardConfirmModal
          entry={overlay.entry}
          chunk={overlay.chunk}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          onConfirm={() => void handleConfirmDiscard()}
          onCancel={() => setOverlay(null)}
        />
      ) : null}

      {overlay?.kind === "ref-picker" ? (
        <RefPickerModal
          options={refOptions}
          selectedIndex={refSelectedIndex}
          query={refQuery}
          loading={loadingRefs}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          onQueryChange={setRefQuery}
          onSelectOption={handleSelectRefOption}
        />
      ) : null}

      {overlay?.kind === "repo-picker" ? (
        <RepoPickerModal
          repos={filteredWorkspaceRepos}
          activeRoot={repo.root}
          selectedIndex={repoSelectedIndex}
          query={repoQuery}
          loading={loadingRepos}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          onQueryChange={setRepoQuery}
          onSelectRepo={handleSelectRepo}
        />
      ) : null}

      {overlay?.kind === "theme-picker" ? (
        <ThemePickerModal
          themes={filteredThemes}
          selectedIndex={themeSelectedIndex}
          activeThemeName={overlay.previousTheme}
          themeMode={themeMode}
          query={themeQuery}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          onQueryChange={(q) => {
            setThemeQuery(q)
            setThemeSelectedIndex(0)
            const match = THEME_NAMES.find((n) => n.toLowerCase().includes(q.trim().toLowerCase()))
            if (match) setThemeName(match)
          }}
          onSelectTheme={(chosen) => {
            setThemeName(chosen)
            saveUserConfig({ themeName: chosen })
            setOverlay(null)
            showToast(`Theme: ${chosen} (${themeMode})`)
          }}
        />
      ) : null}

      {overlay?.kind === "help" ? (
        <CommandPaletteModal
          commands={filteredCommands}
          selectedIndex={commandSelectedIndex}
          query={commandQuery}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          onQueryChange={(q) => {
            setCommandQuery(q)
            setCommandSelectedIndex(0)
          }}
          onHoverIndex={setCommandSelectedIndex}
          onSelectCommand={(cmd: CommandItem) => executeCommand(cmd.id)}
          onClose={() => setOverlay(null)}
        />
      ) : null}
    </box>
  )
}
