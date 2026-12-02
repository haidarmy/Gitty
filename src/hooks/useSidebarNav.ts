import { useCallback, useEffect, useMemo, useState } from "react"
import { adjacentFile, buildSidebarRows, findNextSelectableIndex } from "../tree/rows"
import type { DiffSource, FileSection, GitFileEntry } from "../git/types"
import type { SidebarRow, SidebarViewMode } from "../tree/types"

export interface UseSidebarNavOptions {
  files: readonly GitFileEntry[]
  sourceMode: DiffSource["mode"]
  sourceContext?: string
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
  moveSidebarSelection: (delta: 1 | -1) => void
  selectAdjacentFile: (activeId: string | undefined, delta: 1 | -1) => void
  resetSidebarNav: () => void
}

export function useSidebarNav({
  files,
  sourceMode,
  sourceContext,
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
        mode: sourceMode,
        context: sourceContext,
        viewMode,
        query: filterQuery,
        collapsedSections,
        collapsedDirs,
      }),
    [files, sourceMode, sourceContext, viewMode, filterQuery, collapsedSections, collapsedDirs],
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
    [blurInputs, setActiveEntry, setFocusPane, setSelectedRowId, toggleDirCollapse, toggleSectionCollapse],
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
    [rows, selectedRowId, setActiveEntry, setSelectedRowId],
  )

  const selectAdjacentFile = useCallback(
    (activeId: string | undefined, delta: 1 | -1) => {
      const entry = adjacentFile(rows, activeId, delta)
      if (!entry) return
      setSelectedRowId(entry.id)
      setActiveEntry(entry)
    },
    [rows, setActiveEntry, setSelectedRowId],
  )

  const resetSidebarNav = useCallback(() => {
    setCollapsedDirs(new Set())
  }, [])

  // Keep selection valid when filtering or collapsing rows
  useEffect(() => {
    if (rows.length === 0) {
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
  }, [rows, selectedRowId, setActiveEntry, setSelectedRowId])

  return {
    rows,
    viewMode,
    toggleViewMode,
    collapsedSections,
    collapsedDirs,
    toggleSectionCollapse,
    toggleDirCollapse,
    handleSelectRow,
    moveSidebarSelection,
    selectAdjacentFile,
    resetSidebarNav,
  }
}
