import type { ScrollBoxRenderable } from "@opentui/core"
import { useCallback, type RefObject } from "react"
import type { DiffSource, GitFileEntry, WorkspaceRepo } from "../git/types"
import type { ShowToast } from "./types"
import type { ChunkUndoApi } from "./useChunkUndo"
import type { RepoFilesApi } from "./useRepoFiles"
import type { SidebarNavApi } from "./useSidebarNav"

export interface UseLayoutControlsOptions {
  termWidth: number
  autoHideSidebarWidth: number
  minSplitWidth: number
  canSplit: boolean
  diffView: "split" | "unified"
  setDiffView: ( updater: "split" | "unified" | ((prev: "split" | "unified") => "split" | "unified")) => void
  setWrapMode: (updater: (prev: "none" | "char") => "none" | "char") => void
  setSidebarOverride: (updater: (prev: boolean | null) => boolean | null) => void
  setFocusPane: (pane: "sidebar" | "diff") => void
  setSelectedRowId: (id: string | undefined) => void
  setCommitMessage: (msg: string) => void
  setFilterQuery: (q: string) => void
  setSource: (source: DiffSource) => void
  setHasCommits: (hasCommits: boolean) => void
  activeEntryRef: RefObject<GitFileEntry | undefined>
  selectedRowIdRef: RefObject<string | undefined>
  diffScrollRef: RefObject<ScrollBoxRenderable | null>
  repoFiles: RepoFilesApi
  nav: SidebarNavApi
  chunkUndo: ChunkUndoApi
  showToast: ShowToast
}

export function useLayoutControls({
  termWidth,
  autoHideSidebarWidth,
  minSplitWidth,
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
  repoFiles,
  nav,
  chunkUndo,
  showToast,
}: UseLayoutControlsOptions) {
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
    [
      activeEntryRef,
      chunkUndo,
      nav,
      repoFiles,
      selectedRowIdRef,
      setCommitMessage,
      setFilterQuery,
      setHasCommits,
      setSelectedRowId,
      setSource,
    ],
  )

  const toggleSidebar = useCallback(() => {
    setSidebarOverride((prev) => {
      const current = prev ?? termWidth >= autoHideSidebarWidth
      const next = !current
      if (!next) setFocusPane("diff")
      return next
    })
  }, [autoHideSidebarWidth, setFocusPane, setSidebarOverride, termWidth])

  const toggleDiffView = useCallback(() => {
    if (!canSplit && diffView === "split") {
      setDiffView("unified")
      return
    }
    if (!canSplit && diffView === "unified") {
      showToast(`Terminal too narrow for split view (<${minSplitWidth} cols)`, "warning")
      return
    }
    setDiffView((v) => (v === "split" ? "unified" : "split"))
  }, [canSplit, diffView, minSplitWidth, setDiffView, showToast])

  const toggleWrapMode = useCallback(() => {
    setWrapMode((w) => (w === "none" ? "char" : "none"))
  }, [setWrapMode])

  return { onSwitchRepo, toggleSidebar, toggleDiffView, toggleWrapMode }
}
