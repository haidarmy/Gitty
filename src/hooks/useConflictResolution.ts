import type { ScrollBoxRenderable } from "@opentui/core"
import { useCallback, useEffect, useRef, useState, type RefObject } from "react"
import { stageFile } from "../git/actions"
import {
  loadConflictFile,
  resolveNonMarkerConflict,
  writeResolvedFile,
  type LoadedConflictFile,
} from "../git/conflicts"
import type { DiffSource, GitFileEntry } from "../git/types"
import {
  applyAllConflictResolutions,
  applyConflictResolution,
  computeInlineConflictRowOffsets,
  hasConflictMarkers,
  parseConflictMarkers,
  type ConflictChoice,
} from "../tree/conflicts"
import type { ShowToast } from "./types"
import type { ChunkUndoRecord } from "./useChunkUndo"
import type { RefreshFiles } from "./useRepoFiles"

export type ConflictViewMode = "inline" | "three-way"
export type NonMarkerChoice = "current" | "incoming" | "delete" | "base"

export interface UseConflictResolutionOptions {
  repoRoot: string
  source: DiffSource
  activeEntry: GitFileEntry | undefined
  diffPaneWidth: number
  termHeight: number
  patchReloadTick: number
  diffScrollRef: RefObject<ScrollBoxRenderable | null>
  refreshFiles: RefreshFiles
  reloadPatch: () => void
  recordChunkAction: (record: ChunkUndoRecord) => void
  showToast: ShowToast
}

export interface ConflictResolutionApi {
  conflictFile: LoadedConflictFile | undefined
  loadingConflict: boolean
  conflictError: string | undefined
  conflictView: ConflictViewMode
  canThreeWay: boolean
  effectiveConflictView: ConflictViewMode
  conflictIndex: number
  conflictCount: number
  setConflictIndex: (index: number) => void
  toggleConflictView: () => void
  jumpConflict: (delta: 1 | -1) => void
  resolveConflict: (regionIndex: number, choice: ConflictChoice) => Promise<void>
  resolveAllConflicts: (choice: ConflictChoice, targetEntry?: GitFileEntry) => Promise<void>
  resolveNonMarker: (choice: NonMarkerChoice, targetEntry?: GitFileEntry) => Promise<void>
  stageResolved: (targetEntry?: GitFileEntry) => Promise<void>
}

export function useConflictResolution({
  repoRoot,
  source,
  activeEntry,
  diffPaneWidth,
  termHeight,
  patchReloadTick,
  diffScrollRef,
  refreshFiles,
  reloadPatch,
  recordChunkAction,
  showToast,
}: UseConflictResolutionOptions): ConflictResolutionApi {
  const [conflictFile, setConflictFile] = useState<LoadedConflictFile | undefined>(undefined)
  const [loadingConflict, setLoadingConflict] = useState<boolean>(false)
  const [conflictError, setConflictError] = useState<string | undefined>(undefined)
  const [conflictView, setConflictView] = useState<ConflictViewMode>("inline")
  const [conflictIndex, setConflictIndex] = useState<number>(0)

  const conflictReqIdRef = useRef<number>(0)
  const loadedConflictKeyRef = useRef<string | undefined>(undefined)

  const canThreeWay = diffPaneWidth >= 100 && termHeight >= 18
  const effectiveConflictView: ConflictViewMode =
    conflictView === "three-way" && canThreeWay ? "three-way" : "inline"

  useEffect(() => {
    if (source.mode !== "working" || !activeEntry || activeEntry.section !== "conflicts") {
      loadedConflictKeyRef.current = undefined
      setConflictFile(undefined)
      setConflictError(undefined)
      setLoadingConflict(false)
      setConflictIndex(0)
      return
    }

    const nextKey = `${repoRoot}:${activeEntry.id}`
    const isNewTarget = loadedConflictKeyRef.current !== nextKey
    if (isNewTarget) {
      loadedConflictKeyRef.current = nextKey
      setConflictFile(undefined)
      setConflictIndex(0)
      diffScrollRef.current?.scrollTo(0)
    }

    const reqId = ++conflictReqIdRef.current
    if (isNewTarget) {
      setLoadingConflict(true)
    }
    setConflictError(undefined)

    loadConflictFile(repoRoot, activeEntry)
      .then((res) => {
        if (reqId !== conflictReqIdRef.current) return
        setConflictFile(res)
        const count = res.parsed.regions.length
        if (isNewTarget) {
          const offsets = computeInlineConflictRowOffsets(res.parsed)
          if (offsets.length > 0 && effectiveConflictView === "inline") {
            diffScrollRef.current?.scrollTo(Math.max(0, offsets[0]! - 1))
          }
        } else {
          setConflictIndex((prev) => (count === 0 ? 0 : Math.min(prev, count - 1)))
        }
      })
      .catch((err) => {
        if (reqId !== conflictReqIdRef.current) return
        setConflictError(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        if (reqId === conflictReqIdRef.current) {
          setLoadingConflict(false)
        }
      })
  }, [repoRoot, activeEntry, source, patchReloadTick])

  const conflictCount = conflictFile?.parsed.regions.length ?? 0

  const toggleConflictView = useCallback(() => {
    if (conflictView === "inline") {
      if (!canThreeWay) {
        showToast("Terminal too small for 3-way view (<100x18)", "error")
        return
      }
      setConflictView("three-way")
      showToast("Conflict view: 3-way merge editor")
    } else {
      setConflictView("inline")
      showToast("Conflict view: inline CodeLens")
    }
  }, [canThreeWay, conflictView, showToast])

  const jumpConflict = useCallback(
    (delta: 1 | -1) => {
      if (!conflictFile || conflictFile.parsed.regions.length === 0) return
      const count = conflictFile.parsed.regions.length
      const targetIdx = (conflictIndex + delta + count) % count
      setConflictIndex(targetIdx)
      if (effectiveConflictView === "inline") {
        const offsets = computeInlineConflictRowOffsets(conflictFile.parsed)
        const row = offsets[targetIdx]
        if (row !== undefined) {
          diffScrollRef.current?.scrollTo(Math.max(0, row - 1))
        }
      }
    },
    [conflictFile, conflictIndex, diffScrollRef, effectiveConflictView],
  )

  const resolveConflict = useCallback(
    async (regionIndex: number, choice: ConflictChoice) => {
      if (
        source.mode !== "working" ||
        !activeEntry ||
        activeEntry.section !== "conflicts" ||
        !conflictFile
      ) {
        return
      }
      const region = conflictFile.parsed.regions[regionIndex]
      if (!region) return
      if (choice === "base" && region.baseLines === undefined) {
        showToast("No diff3 base block in this conflict", "error")
        return
      }
      try {
        const nextText = applyConflictResolution(conflictFile.parsed, regionIndex, choice)
        recordChunkAction({
          kind: "conflict",
          path: activeEntry.path,
          previousText: conflictFile.worktreeText,
          summary: `conflict ${regionIndex + 1} (${choice})`,
        })
        await writeResolvedFile(repoRoot, activeEntry.path, nextText)
        const nextParsed = parseConflictMarkers(nextText)
        setConflictFile((prev) =>
          prev && prev.path === activeEntry.path
            ? {
                ...prev,
                worktreeText: nextText,
                parsed: nextParsed,
                totalLines: nextParsed.lineCount,
              }
            : prev,
        )
        const remaining = nextParsed.regions.length
        setConflictIndex((prev) => (remaining === 0 ? 0 : Math.min(prev, remaining - 1)))
        if (remaining === 0) {
          showToast(
            `All conflicts resolved in ${activeEntry.path} — press s or click [Stage Resolved]`,
          )
        } else {
          showToast(
            `Resolved conflict ${regionIndex + 1} (${choice}) — ${remaining} left`,
          )
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err), "error")
      }
    },
    [activeEntry, conflictFile, recordChunkAction, repoRoot, showToast, source.mode],
  )

  const resolveNonMarker = useCallback(
    async (choice: NonMarkerChoice, targetEntry?: GitFileEntry) => {
      const entry = targetEntry ?? activeEntry
      if (source.mode !== "working" || !entry || entry.section !== "conflicts") return
      try {
        const loaded =
          conflictFile && conflictFile.path === entry.path
            ? conflictFile
            : await loadConflictFile(repoRoot, entry)
        const outcome = await resolveNonMarkerConflict(repoRoot, entry, choice, loaded.stages)
        if (outcome === "staged") {
          await refreshFiles(true)
          reloadPatch()
          showToast(`Resolved ${entry.path} (${choice}) and staged`)
        } else {
          await refreshFiles(true, source, true)
          reloadPatch()
          showToast(
            `Applied ${choice} to ${entry.path} — press s or click [Stage Resolved]`,
          )
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err), "error")
      }
    },
    [activeEntry, conflictFile, refreshFiles, reloadPatch, repoRoot, showToast, source],
  )

  const resolveAllConflicts = useCallback(
    async (choice: ConflictChoice, targetEntry?: GitFileEntry) => {
      const entry = targetEntry ?? activeEntry
      if (source.mode !== "working" || !entry || entry.section !== "conflicts") return
      try {
        const loaded =
          conflictFile && conflictFile.path === entry.path
            ? conflictFile
            : await loadConflictFile(repoRoot, entry)

        if (loaded.parsed.regions.length === 0) {
          if (choice === "current" || choice === "incoming" || choice === "base") {
            await resolveNonMarker(choice, entry)
          }
          return
        }

        const nextText = applyAllConflictResolutions(loaded.parsed, choice)
        recordChunkAction({
          kind: "conflict",
          path: entry.path,
          previousText: loaded.worktreeText,
          summary: `all conflicts (${choice})`,
        })
        await writeResolvedFile(repoRoot, entry.path, nextText)
        const nextParsed = parseConflictMarkers(nextText)
        if (activeEntry?.path === entry.path) {
          setConflictFile((prev) =>
            prev && prev.path === entry.path
              ? {
                  ...prev,
                  worktreeText: nextText,
                  parsed: nextParsed,
                  totalLines: nextParsed.lineCount,
                }
              : prev,
          )
          setConflictIndex(0)
        }
        showToast(
          `Resolved all conflicts (${choice}) in ${entry.path} — press s or click [Stage Resolved]`,
        )
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err), "error")
      }
    },
    [activeEntry, conflictFile, recordChunkAction, repoRoot, resolveNonMarker, showToast, source.mode],
  )

  const stageResolved = useCallback(
    async (targetEntry?: GitFileEntry) => {
      const entry = targetEntry ?? activeEntry
      if (source.mode !== "working" || !entry) return
      try {
        const latest = await loadConflictFile(repoRoot, entry)
        if (!latest.binary && latest.worktreeExists && hasConflictMarkers(latest.worktreeText)) {
          const count = latest.parsed.regions.length || 1
          showToast(
            `${count} unresolved conflict${count === 1 ? "" : "s"} remain in ${entry.path} — resolve before staging`,
            "error",
          )
          return
        }
        await stageFile(repoRoot, entry.path)
        await refreshFiles(true)
        reloadPatch()
        showToast(`Marked ${entry.path} as resolved (staged)`)
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err), "error")
      }
    },
    [activeEntry, refreshFiles, reloadPatch, repoRoot, showToast, source.mode],
  )

  return {
    conflictFile,
    loadingConflict,
    conflictError,
    conflictView,
    canThreeWay,
    effectiveConflictView,
    conflictIndex,
    conflictCount,
    setConflictIndex,
    toggleConflictView,
    jumpConflict,
    resolveConflict,
    resolveAllConflicts,
    resolveNonMarker,
    stageResolved,
  }
}
