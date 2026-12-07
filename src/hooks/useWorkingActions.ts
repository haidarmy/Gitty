import { useCallback, useMemo } from "react"
import {
  commitChanges,
  discardFile,
  discardFiles,
  revertChunk,
  stageAll,
  stageChunk,
  stageFile,
  unstageAll,
  unstageChunk,
  unstageFile,
} from "../git/actions"
import type { ChunkContextMenuActionId, FileContextMenuActionId } from "../components/overlays/ContextMenu"
import { loadConflictFile } from "../git/conflicts"
import { hasConflictMarkers } from "../tree/conflicts"
import type { DiffSource, GitFileEntry, PatchResult } from "../git/types"
import { findChunkAtRow } from "../tree/chunks"
import type { DiffChunk } from "../tree/types"
import type { ChunkUndoRecord } from "./useChunkUndo"
import type { RefreshFiles } from "./useRepoFiles"
import type { OverlayState, SetOverlay, ShowToast } from "./types"
import { useSectionActions, type SectionActionsApi } from "./useSectionActions"
import { errorMessage } from "../tree/toast"

export interface UseWorkingActionsOptions {
  repoRoot: string
  source: DiffSource
  files: readonly GitFileEntry[]
  /** The working tree, which the commit box counts whatever diff is shown. */
  workingFiles: readonly GitFileEntry[]
  activeEntry: GitFileEntry | undefined
  patch: PatchResult | undefined
  loadingPatch: boolean
  diffChunks: readonly DiffChunk[]
  hunkIndex: number
  setHunkIndex: (index: number) => void
  hasCommits: boolean
  setHasCommits: (hasCommits: boolean) => void
  sidebarVisible: boolean
  overlay: OverlayState
  setOverlay: SetOverlay
  commitMessage: string
  setCommitMessage: (message: string) => void
  setCommitFocused: (focused: boolean) => void
  setSidebarOverride: (value: boolean | null) => void
  setFilterOpen: (open: boolean) => void
  setFocusPane: (pane: "sidebar" | "diff") => void
  blurInputs: () => void
  showToast: ShowToast
  refreshFiles: RefreshFiles
  reloadPatch: () => void
  recordChunkAction: (record: ChunkUndoRecord) => void
  clearChunkUndo: () => void
  onResolveAllConflicts?: (choice: "current" | "incoming", entry: GitFileEntry) => Promise<void>
  onOpenEditor?: (entry: GitFileEntry) => void
  onRevealFile?: (entry: GitFileEntry) => void
  onCopyRelativePath?: (entry: GitFileEntry) => void
}

export interface WorkingActionsApi extends SectionActionsApi {
  stagedCount: number
  focusCommit: () => void
  /** Commits `message` when given, else the stored commit message. */
  handleCommit: (message?: string) => Promise<void>
  handleToggleStage: (entry: GitFileEntry) => Promise<void>
  handleStageAll: () => Promise<void>
  handleUnstageAll: () => Promise<void>
  handleRefresh: () => Promise<void>
  handleConfirmDiscard: () => Promise<void>
  handleOpenContextMenu: (entry: GitFileEntry, x: number, y: number) => void
  handleContextMenuAction: (entry: GitFileEntry, action: FileContextMenuActionId) => void
  handleOpenChunkMenu: (x: number, y: number, targetChunk?: DiffChunk) => void
  handleChunkContextMenu: (diffRow: number, x: number, y: number) => void
  handleChunkMenuAction: (
    entry: GitFileEntry,
    chunk: DiffChunk,
    action: ChunkContextMenuActionId,
  ) => Promise<void>
}

export function useWorkingActions({
  repoRoot, source, files, workingFiles, activeEntry, patch, loadingPatch, diffChunks, hunkIndex,
  setHunkIndex, hasCommits, setHasCommits, sidebarVisible,
  overlay, setOverlay, commitMessage, setCommitMessage, setCommitFocused,
  setSidebarOverride, setFilterOpen, setFocusPane, blurInputs, showToast, refreshFiles,
  reloadPatch, recordChunkAction, clearChunkUndo, onResolveAllConflicts,
  onOpenEditor, onRevealFile, onCopyRelativePath,
}: UseWorkingActionsOptions): WorkingActionsApi {
  const stagedCount = useMemo(
    () => workingFiles.filter((f) => f.section === "staged").length,
    [workingFiles],
  )

  const focusCommit = useCallback(() => {
    if (!sidebarVisible) setSidebarOverride(true)
    setFilterOpen(false)
    setFocusPane("sidebar")
    setCommitFocused(true)
  }, [setFilterOpen, setFocusPane, setSidebarOverride, sidebarVisible])

  const handleToggleStage = useCallback(
    async (entry: GitFileEntry) => {
      blurInputs()
      if (source.mode !== "working") {
        showToast("Staging only available in working tree mode", "warning")
        return
      }
      try {
        if (entry.section === "staged") {
          await unstageFile(repoRoot, entry.path, hasCommits)
          showToast(`Unstaged ${entry.path}`, "success")
        } else if (entry.section === "conflicts") {
          const latest = await loadConflictFile(repoRoot, entry)
          if (!latest.binary && latest.worktreeExists && hasConflictMarkers(latest.worktreeText)) {
            const count = latest.parsed.regions.length || 1
            showToast(
              `${count} unresolved conflict${count === 1 ? "" : "s"} remain in ${entry.path} — resolve before staging`,
              "warning",
            )
            return
          }
          await stageFile(repoRoot, entry.path)
          showToast(`Marked ${entry.path} as resolved (staged)`, "success")
        } else {
          await stageFile(repoRoot, entry.path)
          showToast(`Staged ${entry.path}`, "success")
        }
        await refreshFiles(true)
        reloadPatch()
      } catch (err) {
        showToast(errorMessage(err), "error", entry.section === "staged" ? "Unstaging failed" : "Staging failed")
      }
    },
    [blurInputs, hasCommits, refreshFiles, reloadPatch, repoRoot, showToast, source.mode],
  )

  const handleStageAll = useCallback(async () => {
    if (source.mode !== "working") {
      showToast("Staging only available in working tree mode", "warning")
      return
    }
    if (files.every((f) => f.section === "staged")) {
      showToast("Nothing to stage")
      return
    }
    try {
      await stageAll(repoRoot)
      await refreshFiles(true)
      reloadPatch()
      showToast("Staged all changes", "success")
    } catch (err) {
      showToast(errorMessage(err), "error", "Staging failed")
    }
  }, [files, refreshFiles, reloadPatch, repoRoot, showToast, source.mode])

  const handleUnstageAll = useCallback(async () => {
    if (source.mode !== "working") {
      showToast("Unstaging only available in working tree mode", "warning")
      return
    }
    if (stagedCount === 0) {
      showToast("Nothing to unstage")
      return
    }
    try {
      await unstageAll(repoRoot, hasCommits)
      await refreshFiles(true)
      reloadPatch()
      showToast("Unstaged all changes", "success")
    } catch (err) {
      showToast(errorMessage(err), "error", "Unstaging failed")
    }
  }, [hasCommits, refreshFiles, reloadPatch, repoRoot, showToast, source.mode, stagedCount])

  const handleRefresh = useCallback(async () => {
    await refreshFiles(true)
    reloadPatch()
    showToast("Refreshed git status", "success")
  }, [refreshFiles, reloadPatch, showToast])

  const handleConfirmDiscard = useCallback(async () => {
    if (overlay?.kind !== "discard") return
    const target = overlay.entry
    const chunk = overlay.chunk
    const many = overlay.entries
    setOverlay(null)
    try {
      if (many) {
        await discardFiles(repoRoot, many)
        const count = `${many.length} file${many.length === 1 ? "" : "s"}`
        showToast(target.section === "untracked" ? `Deleted ${count}` : `Discarded changes in ${count}`, "success")
      } else if (chunk) {
        await revertChunk(repoRoot, target, chunk.patch)
        showToast(
          target.section === "untracked"
            ? `Deleted ${target.path}`
            : `Reverted chunk ${chunk.index + 1} in ${target.path}`,
          "success",
        )
      } else {
        await discardFile(repoRoot, target)
        showToast(
          target.section === "untracked"
            ? `Deleted ${target.path}`
            : target.section === "conflicts"
              ? `Reset conflict markers in ${target.path}`
              : `Discarded changes in ${target.path}`,
          "success",
        )
      }
      await refreshFiles(true)
      reloadPatch()
    } catch (err) {
      showToast(errorMessage(err), "error", "Discard failed")
    }
  }, [overlay, refreshFiles, reloadPatch, repoRoot, setOverlay, showToast])

  const handleOpenContextMenu = useCallback(
    (entry: GitFileEntry, x: number, y: number) => {
      blurInputs()
      if (source.mode === "working") setOverlay({ kind: "context-menu", entry, x, y, selectedIndex: 0 })
    },
    [blurInputs, setOverlay, source.mode],
  )

  const handleContextMenuAction = useCallback(
    (entry: GitFileEntry, action: FileContextMenuActionId) => {
      if (action === "discard") {
        setOverlay({ kind: "discard", entry })
        return
      }
      setOverlay(null)
      if (action === "open-editor") { onOpenEditor?.(entry); return }
      if (action === "reveal") { onRevealFile?.(entry); return }
      if (action === "copy-relative-path") { onCopyRelativePath?.(entry); return }
      if (action === "accept-current") { void onResolveAllConflicts?.("current", entry); return }
      if (action === "accept-incoming") { void onResolveAllConflicts?.("incoming", entry); return }
      void handleToggleStage(entry)
    },
    [handleToggleStage, onCopyRelativePath, onOpenEditor, onResolveAllConflicts, onRevealFile, setOverlay],
  )
  const handleOpenChunkMenu = useCallback(
    (x: number, y: number, targetChunk?: DiffChunk) => {
      blurInputs()
      if (source.mode !== "working" || !activeEntry || loadingPatch || !patch || patch.truncated) {
        return
      }
      const chunk =
        targetChunk ?? diffChunks[Math.min(hunkIndex, Math.max(0, diffChunks.length - 1))]
      if (!chunk) return
      setHunkIndex(chunk.index)
      setOverlay({ kind: "chunk-menu", entry: activeEntry, chunk, x, y, selectedIndex: 0 })
    },
    [
      activeEntry,
      blurInputs,
      diffChunks,
      hunkIndex,
      loadingPatch,
      patch,
      setHunkIndex,
      setOverlay,
      source.mode,
    ],
  )

  const handleChunkContextMenu = useCallback(
    (diffRow: number, x: number, y: number) => {
      const chunk = findChunkAtRow(diffChunks, diffRow)
      if (!chunk) return
      setFocusPane("diff")
      handleOpenChunkMenu(x, y, chunk)
    },
    [diffChunks, handleOpenChunkMenu, setFocusPane],
  )

  const handleChunkMenuAction = useCallback(
    async (entry: GitFileEntry, chunk: DiffChunk, action: ChunkContextMenuActionId) => {
      if (action === "discard") { setOverlay({ kind: "discard", entry, chunk }); return }
      setOverlay(null)
      if (action === "open-editor") { onOpenEditor?.(entry); return }
      if (action === "reveal") { onRevealFile?.(entry); return }
      if (source.mode !== "working") {
        showToast("Chunk staging only available in working tree mode", "warning")
        return
      }
      try {
        if (action === "unstage") {
          await unstageChunk(repoRoot, entry, chunk.patch, hasCommits)
          recordChunkAction({
            action: "unstage",
            entry,
            chunkIndex: chunk.index,
            patch: chunk.patch,
          })
          showToast(`Unstaged chunk ${chunk.index + 1} in ${entry.path}`, "success")
        } else {
          await stageChunk(repoRoot, entry, chunk.patch)
          recordChunkAction({
            action: "stage",
            entry,
            chunkIndex: chunk.index,
            patch: chunk.patch,
          })
          showToast(`Staged chunk ${chunk.index + 1} in ${entry.path}`, "success")
        }
        await refreshFiles(true)
        reloadPatch()
      } catch (err) {
        showToast(errorMessage(err), "error", "Chunk action failed")
      }
    },
    [hasCommits, onOpenEditor, onRevealFile, recordChunkAction, refreshFiles, reloadPatch, repoRoot, setOverlay, showToast, source.mode],
  )

  const handleCommit = useCallback(async (message?: string) => {
    const msg = (message ?? commitMessage).trim()
    if (!msg) {
      focusCommit()
      showToast("Enter a commit message", "warning")
      return
    }
    if (stagedCount === 0) {
      showToast("No staged changes to commit", "warning")
      return
    }
    try {
      await commitChanges(repoRoot, msg)
      setHasCommits(true)
      setCommitMessage("")
      setCommitFocused(false)
      clearChunkUndo()
      await refreshFiles(false)
      reloadPatch()
      showToast(`Committed: ${msg.split("\n")[0]}`, "success")
    } catch (err) {
      showToast(errorMessage(err), "error", "Commit failed")
    }
  }, [
    clearChunkUndo,
    commitMessage,
    focusCommit,
    refreshFiles,
    reloadPatch,
    repoRoot,
    setHasCommits,
    setCommitMessage,
    showToast,
    stagedCount,
  ])

  const sectionActions = useSectionActions({
    repoRoot, workingFiles, setOverlay, showToast, refreshFiles, reloadPatch, handleUnstageAll,
  })

  return {
    ...sectionActions,
    stagedCount,
    focusCommit,
    handleCommit,
    handleToggleStage,
    handleStageAll,
    handleUnstageAll,
    handleRefresh,
    handleConfirmDiscard,
    handleOpenContextMenu,
    handleContextMenuAction,
    handleOpenChunkMenu,
    handleChunkContextMenu,
    handleChunkMenuAction,
  }
}
