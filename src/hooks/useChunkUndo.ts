import { useCallback, useRef } from "react"
import { stageChunk, unstageChunk, unstageFile } from "../git/actions"
import { writeResolvedFile } from "../git/conflicts"
import type { DiffSource, FileSection, GitFileEntry } from "../git/types"
import type { RefreshFiles } from "./useRepoFiles"
import type { ShowToast } from "./types"

export type ChunkUndoRecord =
  | {
      kind?: "chunk"
      action: "stage" | "unstage"
      entry: GitFileEntry
      chunkIndex: number
      patch: string
    }
  | {
      kind: "conflict"
      path: string
      previousText: string
      summary: string
    }

const MAX_CHUNK_UNDO = 50

export interface UseChunkUndoOptions {
  repoRoot: string
  source: DiffSource
  hasCommits: boolean
  refreshFiles: RefreshFiles
  reloadPatch: () => void
  showToast: ShowToast
}

export interface ChunkUndoApi {
  recordChunkAction: (record: ChunkUndoRecord) => void
  clearChunkUndo: () => void
  handleUndoChunk: () => Promise<void>
}

export function useChunkUndo({
  repoRoot,
  source,
  hasCommits,
  refreshFiles,
  reloadPatch,
  showToast,
}: UseChunkUndoOptions): ChunkUndoApi {
  const chunkUndoStackRef = useRef<ChunkUndoRecord[]>([])

  const recordChunkAction = useCallback((record: ChunkUndoRecord) => {
    const stack = chunkUndoStackRef.current
    if (stack.length >= MAX_CHUNK_UNDO) stack.shift()
    stack.push(record)
  }, [])

  const clearChunkUndo = useCallback(() => {
    chunkUndoStackRef.current = []
  }, [])

  const handleUndoChunk = useCallback(async () => {
    if (source.mode !== "working") {
      showToast("Undo only available in working tree mode", "error")
      return
    }
    const last = chunkUndoStackRef.current.pop()
    if (!last) {
      showToast("Nothing to undo")
      return
    }
    try {
      if (last.kind === "conflict") {
        await writeResolvedFile(repoRoot, last.path, last.previousText)
        await refreshFiles(true, source, false, `conflicts:${last.path}`)
        reloadPatch()
        showToast(`Undid ${last.summary} in ${last.path}`)
        return
      }
      const targetSection: FileSection = last.action === "stage" ? last.entry.section : "staged"
      if (last.action === "stage") {
        if (last.entry.section === "untracked") {
          await unstageFile(repoRoot, last.entry.path, hasCommits)
        } else {
          await unstageChunk(
            repoRoot,
            { ...last.entry, section: "staged" },
            last.patch,
            hasCommits,
          )
        }
        showToast(`Undid stage of chunk ${last.chunkIndex + 1} in ${last.entry.path}`)
      } else {
        await stageChunk(repoRoot, { ...last.entry, section: "changes" }, last.patch)
        showToast(`Undid unstage of chunk ${last.chunkIndex + 1} in ${last.entry.path}`)
      }
      await refreshFiles(true, source, false, `${targetSection}:${last.entry.path}`)
      reloadPatch()
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error")
    }
  }, [hasCommits, refreshFiles, repoRoot, showToast, source, reloadPatch])

  return { recordChunkAction, clearChunkUndo, handleUndoChunk }
}
