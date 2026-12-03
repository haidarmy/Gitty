import { useCallback, useEffect, useMemo, useState } from "react"
import { adjacentEntry, adjacentFile, buildSidebarRows, findNextSelectableIndex } from "../tree/rows"
import type { DiffSource, FileSection, GitFileEntry } from "../git/types"
import type { SidebarRow, SidebarViewMode } from "../tree/types"

export interface UseSidebarNavOptions {
  /** The working tree, which the list shows whatever is being viewed. */
  files: readonly GitFileEntry[]
  /** Files of the viewed commit, comparison or stash, for stepping through them. */
  sourceFiles: readonly GitFileEntry[]
  sourceMode: DiffSource["mode"]
  setSource: (source: DiffSource) => void
  setNextPreferredId: (id: string | undefined) => void
  filterQuery: string
  selectedRowId: string | undefined
  setSelectedRowId: (id: string | undefined) => void
  setActiveEntry: (entry: GitFileEntry | undefined) => void
  setFocusPane: (pane: "sidebar" | "diff") => void
  blurInputs: () => void
}

export interface SidebarNavApi {
  rows: SidebarRow[]
  viewMode: SidebarViewMode
  toggleViewMode: () => void
  collapsedSections: Set<FileSection>
  collapsedDirs: Set<string>
  toggleSectionCollapse: (section: FileSection) => void
  toggleDirCollapse: (section: FileSection, dirPath: string) => void
  handleSelectRow: (row: SidebarRow) => void
  /** Shows a working-tree file, leaving a viewed commit, comparison or stash. */
  openFile: (entry: GitFileEntry) => void
  moveSidebarSelection: (delta: 1 | -1) => void
  adjacentFile: (activeId: string | undefined, delta: 1 | -1) => GitFileEntry | undefined
  selectAdjacentFile: (activeId: string | undefined, delta: 1 | -1) => void
  resetSidebarNav: () => void
}

export function useSidebarNav({
  files,
  sourceFiles,
  sourceMode,
  setSource,
  setNextPreferredId,
  filterQuery,
  selectedRowId,
  setSelectedRowId,
  setActiveEntry,
  setFocusPane,
  blurInputs,
}: UseSidebarNavOptions): SidebarNavApi {
  const [viewMode, setViewMode] = useState<SidebarViewMode>("list")
  const [collapsedSections, setCollapsedSections] = useState<Set<FileSection>>(() => new Set())
  const [collapsedDirs, setCollapsedDirs] = useState<Set<string>>(() => new Set())

  const rows = useMemo(
    () =>
      buildSidebarRows(files, {
        viewMode,
        query: filterQuery,
        collapsedSections,
        collapsedDirs,
      }),
    [files, viewMode, filterQuery, collapsedSections, collapsedDirs],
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

  const toggleViewMode = useCallback(() => {
    setViewMode((m) => (m === "tree" ? "list" : "tree"))
  }, [])

  // The list is the working tree, so picking a file while a commit, comparison or stash is viewed leaves it.
  const openFile = useCallback(
    (entry: GitFileEntry) => {
      if (sourceMode === "working") {
        setActiveEntry(entry)
        return
      }
      setNextPreferredId(entry.id)
      setSource({ mode: "working" })
    },
    [setActiveEntry, setNextPreferredId, setSource, sourceMode],
  )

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
        openFile(row.entry)
      }
    },
    [blurInputs, openFile, setFocusPane, setSelectedRowId, toggleDirCollapse, toggleSectionCollapse],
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
        openFile(nextRow.entry)
      }
    },
    [openFile, rows, selectedRowId, setSelectedRowId],
  )

  // The list shows the working tree, so a viewed commit, comparison or stash is stepped through by its own files.
  const sortedSource = useMemo(() => [...sourceFiles].sort((a, b) => a.path.localeCompare(b.path)), [sourceFiles])
  const adjacent = useCallback(
    (activeId: string | undefined, delta: 1 | -1) =>
      sourceMode === "working" ? adjacentFile(rows, activeId, delta) : adjacentEntry(sortedSource, activeId, delta),
    [rows, sortedSource, sourceMode],
  )

  const selectAdjacentFile = useCallback(
    (activeId: string | undefined, delta: 1 | -1) => {
      const entry = adjacent(activeId, delta)
      if (!entry) return
      setSelectedRowId(entry.id)
      setActiveEntry(entry)
    },
    [adjacent, setActiveEntry, setSelectedRowId],
  )

  const resetSidebarNav = useCallback(() => {
    setCollapsedDirs(new Set())
  }, [])

  // Keep selection valid when filtering or collapsing rows (a viewed source selects its own files)
  useEffect(() => {
    if (sourceMode !== "working" || rows.length === 0) {
      return
    }
    if (!selectedRowId || !rows.some((r) => r.id === selectedRowId)) {
      const firstFile = rows.find(
        (r): r is Extract<SidebarRow, { kind: "file" }> => r.kind === "file",
      )
      const fallback = firstFile ?? rows[0]
      setSelectedRowId(fallback?.id)
      if (firstFile) {
        setActiveEntry(firstFile.entry)
      }
    }
  }, [rows, selectedRowId, setActiveEntry, setSelectedRowId, sourceMode])

  return {
    rows,
    viewMode,
    toggleViewMode,
    collapsedSections,
    collapsedDirs,
    toggleSectionCollapse,
    toggleDirCollapse,
    handleSelectRow,
    openFile,
    moveSidebarSelection,
    adjacentFile: adjacent,
    selectAdjacentFile,
    resetSidebarNav,
  }
}
