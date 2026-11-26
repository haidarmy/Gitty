import { type DiffRenderable, type ScrollBoxRenderable } from "@opentui/core"
import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react"
import { basename } from "node:path"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { DiffPane } from "./components/DiffPane"
import {
  DiscardConfirmModal,
  HelpModal,
  RefPickerModal,
  buildRefPickerOptions,
  type RefPickerOption,
} from "./components/Overlays"
import { Sidebar } from "./components/Sidebar"
import {
  discardFile,
  loadFilePatch,
  loadRefFiles,
  loadRefs,
  loadWorkingFiles,
  stageAll,
  stageFile,
  unstageAll,
  unstageFile,
  type DiffSource,
  type FileSection,
  type GitFileEntry,
  type GitRefItem,
  type PatchResult,
  type RepoContext,
} from "./git"
import { THEMES, createSyntaxStyle, type ThemeMode } from "./theme"
import {
  buildSidebarRows,
  computePatchStats,
  countHunks,
  findNextSelectableIndex,
  type SidebarRow,
  type SidebarViewMode,
} from "./tree"

const MIN_SPLIT_WIDTH = 100
const AUTO_HIDE_SIDEBAR_WIDTH = 80

export interface AppProps {
  repo: RepoContext
  initialSource?: DiffSource
  initialTheme?: ThemeMode
  onExit: () => void
}

type OverlayState =
  | null
  | { kind: "help" }
  | { kind: "ref-picker" }
  | { kind: "discard"; entry: GitFileEntry }

export function App({ repo, initialSource, initialTheme = "dark", onExit }: AppProps) {
  const renderer = useRenderer()
  const { width: termWidth, height: termHeight } = useTerminalDimensions()

  const [themeMode, setThemeMode] = useState<ThemeMode>(initialTheme)
  const theme = THEMES[themeMode]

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

  const [diffView, setDiffView] = useState<"split" | "unified">("split")
  const [wrapMode, setWrapMode] = useState<"none" | "char">("none")
  const [hunkIndex, setHunkIndex] = useState<number>(0)

  const [overlay, setOverlay] = useState<OverlayState>(null)
  const [refs, setRefs] = useState<GitRefItem[]>([])
  const [loadingRefs, setLoadingRefs] = useState<boolean>(false)
  const [refQuery, setRefQuery] = useState<string>("")
  const [refSelectedIndex, setRefSelectedIndex] = useState<number>(0)

  const [toast, setToast] = useState<{ text: string; kind: "info" | "error" } | null>(null)

  const diffScrollRef = useRef<ScrollBoxRenderable | null>(null)
  const diffRef = useRef<DiffRenderable | null>(null)
  const filesReqIdRef = useRef<number>(0)
  const patchReqIdRef = useRef<number>(0)
  const activeEntryRef = useRef<GitFileEntry | undefined>(undefined)
  activeEntryRef.current = activeEntry
  const selectedRowIdRef = useRef<string | undefined>(undefined)
  selectedRowIdRef.current = selectedRowId

  const showToast = useCallback((text: string, kind: "info" | "error" = "info") => {
    setToast({ text, kind })
  }, [])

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
    async (preserveSelection = true, targetSource: DiffSource = source) => {
      const reqId = ++filesReqIdRef.current
      setLoadingFiles(true)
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
        if (prevEntry) {
          nextActive =
            loaded.find((f) => f.id === prevEntry.id) ??
            loaded.find((f) => f.section === prevEntry.section) ??
            loaded.find((f) => f.path === prevEntry.path) ??
            loaded[0]
        } else {
          nextActive = loaded[0]
        }

        setActiveEntry(nextActive)
        if (prevRowId && (prevRowId.startsWith("section:") || prevRowId.startsWith("dir:"))) {
          setSelectedRowId(prevRowId)
        } else {
          setSelectedRowId(nextActive?.id)
        }
      } catch (err) {
        if (reqId !== filesReqIdRef.current) return
        showToast(err instanceof Error ? err.message : String(err), "error")
      } finally {
        if (reqId === filesReqIdRef.current) {
          setLoadingFiles(false)
        }
      }
    },
    [repo.root, showToast, source],
  )

  useEffect(() => {
    void refreshFiles(false, source)
  }, [source, refreshFiles])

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
      setPatch(undefined)
      setPatchError(undefined)
      setLoadingPatch(false)
      setHunkIndex(0)
      return
    }

    const reqId = ++patchReqIdRef.current
    setLoadingPatch(true)
    setPatchError(undefined)
    setHunkIndex(0)
    diffScrollRef.current?.scrollTo(0)

    loadFilePatch(repo.root, activeEntry, source)
      .then((res) => {
        if (reqId !== patchReqIdRef.current) return
        setPatch(res)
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

  const hunkCount = useMemo(() => (patch?.patch ? countHunks(patch.patch) : 0), [patch])

  const jumpHunk = useCallback((delta: 1 | -1) => {
    const offsets = diffRef.current?.getHunkRowOffsets() ?? []
    if (offsets.length === 0) return
    const curTop = diffScrollRef.current?.scrollTop ?? 0

    let targetIdx = 0
    if (delta > 0) {
      const found = offsets.findIndex((off) => off > curTop)
      targetIdx = found !== -1 ? found : 0
    } else {
      let found = -1
      for (let i = offsets.length - 1; i >= 0; i--) {
        if (offsets[i]! < curTop) {
          found = i
          break
        }
      }
      targetIdx = found !== -1 ? found : offsets.length - 1
    }

    setHunkIndex(targetIdx)
    diffScrollRef.current?.scrollTo(offsets[targetIdx]!)
  }, [])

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
    [toggleDirCollapse, toggleSectionCollapse],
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
      if (source.mode !== "working") {
        showToast("Staging only available in Working Tree mode", "error")
        return
      }
      try {
        if (entry.section === "staged") {
          await unstageFile(repo.root, entry.path, repo.hasCommits)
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
    [refreshFiles, repo.hasCommits, repo.root, showToast, source.mode],
  )

  const handleConfirmDiscard = useCallback(async () => {
    if (overlay?.kind !== "discard") return
    const target = overlay.entry
    setOverlay(null)
    try {
      await discardFile(repo.root, target)
      showToast(
        target.section === "untracked"
          ? `Deleted ${target.path}`
          : `Discarded changes in ${target.path}`,
      )
      await refreshFiles(true)
      setPatchReloadTick((t) => t + 1)
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error")
    }
  }, [overlay, refreshFiles, repo.root, showToast])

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

  useKeyboard((key) => {
    if (key.ctrl && key.name === "c") {
      key.preventDefault()
      onExit()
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
      if (
        key.name === "escape" ||
        key.name === "q" ||
        key.sequence === "?" ||
        (key.name === "/" && key.shift)
      ) {
        key.preventDefault()
        setOverlay(null)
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

    if (filterOpen) {
      if (key.name === "escape") {
        key.preventDefault()
        if (filterQuery.length > 0) {
          setFilterQuery("")
        }
        setFilterOpen(false)
        return
      }
      if (key.name === "return" || key.name === "enter") {
        key.preventDefault()
        setFilterOpen(false)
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

    const isShift = (ch: string) =>
      !key.ctrl &&
      !key.meta &&
      ((key.name.toLowerCase() === ch && key.shift) || key.sequence === ch.toUpperCase())
    const isPlain = (ch: string) =>
      !key.ctrl &&
      !key.meta &&
      key.name.toLowerCase() === ch &&
      !key.shift &&
      key.sequence !== ch.toUpperCase()

    if (isPlain("q")) {
      onExit()
      return
    }

    if (key.sequence === "?" || (key.name === "/" && key.shift)) {
      setOverlay({ kind: "help" })
      return
    }

    if (isPlain("t")) {
      setThemeMode((m) => (m === "dark" ? "light" : "dark"))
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

    if (isPlain("c")) {
      void openRefPicker()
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
      void unstageAll(repo.root, repo.hasCommits)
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
  const repoName = useMemo(() => basename(repo.root) || repo.root, [repo.root])
  const effectiveDiffView = diffView === "split" && canSplit ? "split" : "unified"

  return (
    <box
      width="100%"
      height="100%"
      flexDirection="column"
      backgroundColor={theme.background}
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
          <text fg={theme.text}>{repoName}</text>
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
          <text
            fg={theme.accent}
            onMouseDown={() => setThemeMode((m) => (m === "dark" ? "light" : "dark"))}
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
            theme={theme}
            onFilterChange={setFilterQuery}
            onFilterSubmit={() => {
              setFilterOpen(false)
              setFocusPane("sidebar")
            }}
            onSelectRow={handleSelectRow}
            onToggleStage={(entry) => void handleToggleStage(entry)}
            onToggleViewMode={() =>
              setSidebarViewMode((m) => (m === "tree" ? "list" : "tree"))
            }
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
          theme={theme}
          syntaxStyle={syntaxStyle}
          focused={focusPane === "diff" && !overlay}
          hunkIndex={hunkIndex}
          hunkCount={hunkCount}
          scrollRef={diffScrollRef}
          diffRef={diffRef}
          onToggleView={handleToggleDiffView}
          onOpenRefPicker={() => void openRefPicker()}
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
          <text fg={theme.textMuted}>
            [j/k] nav  [s] stage  [x] discard  [{"]["}] hunk  [v] view  [c] compare  [/] filter  [t] theme  [?] help  [q] quit
          </text>
        )}

        <text fg={theme.primary}>
          <b>{focusPane === "sidebar" ? "SIDEBAR" : "DIFF"}</b>
        </text>
      </box>

      {overlay?.kind === "discard" ? (
        <DiscardConfirmModal
          entry={overlay.entry}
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

      {overlay?.kind === "help" ? (
        <HelpModal
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          onClose={() => setOverlay(null)}
        />
      ) : null}
    </box>
  )
}
