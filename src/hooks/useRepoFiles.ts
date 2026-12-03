import type { DiffRenderable, ScrollBoxRenderable } from "@opentui/core"
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react"
import { loadMergeState } from "../git/conflicts"
import { loadFilePatch } from "../git/patch"
import { loadStashFiles } from "../git/stash"
import { loadRefFiles, loadWorkingFiles } from "../git/status"
import type { DiffSource, GitFileEntry, MergeState, PatchResult, RepoContext } from "../git/types"
import { computeDiffChunks, computeHunkOffsets } from "../tree/chunks"
import type { DiffChunk } from "../tree/types"
import type { ShowToast } from "./types"

export interface UseRepoFilesOptions {
  repo: RepoContext
  source: DiffSource
  diffView: "split" | "unified"
  canSplit: boolean
  activeEntryRef: RefObject<GitFileEntry | undefined>
  selectedRowIdRef: RefObject<string | undefined>
  setSelectedRowId: (id: string | undefined) => void
  diffScrollRef: RefObject<ScrollBoxRenderable | null>
  diffRef: RefObject<DiffRenderable | null>
  showToast: ShowToast
}

export type RefreshFiles = (
  preserveSelection?: boolean,
  targetSource?: DiffSource,
  silent?: boolean,
  preferredId?: string,
) => Promise<void>

export interface RepoFilesApi {
  /** Files of the diff source: the working tree, or the commit, comparison or stash being viewed. */
  files: GitFileEntry[]
  /** The working tree, which the sidebar lists whatever is being viewed. */
  workingFiles: GitFileEntry[]
  mergeState: MergeState | undefined
  loadingFiles: boolean
  activeEntry: GitFileEntry | undefined
  setActiveEntry: (entry: GitFileEntry | undefined) => void
  patch: PatchResult | undefined
  loadingPatch: boolean
  patchError: string | undefined
  patchReloadTick: number
  reloadPatch: () => void
  resetPatch: () => void
  refreshFiles: RefreshFiles
  setNextPreferredId: (id: string | undefined) => void
  diffChunks: DiffChunk[]
  hunkOffsets: number[]
  hunkCount: number
  hunkIndex: number
  setHunkIndex: (index: number) => void
  jumpHunk: (delta: 1 | -1) => void
}

export function useRepoFiles({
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
}: UseRepoFilesOptions): RepoFilesApi {
  const [files, setFiles] = useState<GitFileEntry[]>([])
  const [workingFiles, setWorkingFiles] = useState<GitFileEntry[]>([])
  const [mergeState, setMergeState] = useState<MergeState | undefined>(repo.mergeState)
  const [loadingFiles, setLoadingFiles] = useState<boolean>(true)
  const [activeEntry, setActiveEntry] = useState<GitFileEntry | undefined>(undefined)
  const [patch, setPatch] = useState<PatchResult | undefined>(undefined)
  const [loadingPatch, setLoadingPatch] = useState<boolean>(false)
  const [patchError, setPatchError] = useState<string | undefined>(undefined)
  const [patchReloadTick, setPatchReloadTick] = useState<number>(0)
  const [hunkIndex, setHunkIndex] = useState<number>(0)

  const filesReqIdRef = useRef<number>(0)
  const patchReqIdRef = useRef<number>(0)
  const loadedPatchKeyRef = useRef<string | undefined>(undefined)
  const nextPreferredIdRef = useRef<string | undefined>(undefined)
  const refreshFiles = useCallback(
    async (
      preserveSelection = true,
      targetSource: DiffSource = source,
      silent = false,
      preferredId?: string,
    ) => {
      const reqId = ++filesReqIdRef.current
      if (!silent) {
        setLoadingFiles(true)
      }
      try {
        const viewed =
          targetSource.mode === "working"
            ? undefined
            : targetSource.mode === "stash"
              ? loadStashFiles(repo.root, targetSource)
              : loadRefFiles(repo.root, targetSource)
        const [nextWorking, nextMergeState, loadedViewed] = await Promise.all([
          loadWorkingFiles(repo.root),
          targetSource.mode === "working" ? loadMergeState(repo.root) : undefined,
          viewed,
        ])
        const loaded = loadedViewed ?? nextWorking
        if (reqId !== filesReqIdRef.current) return
        setFiles(loaded)
        setWorkingFiles(nextWorking)
        setMergeState(nextMergeState)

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
        if (
          !preferredId &&
          prevRowId &&
          (prevRowId.startsWith("section:") || prevRowId.startsWith("dir:"))
        ) {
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
    [repo.root, showToast, source, activeEntryRef, selectedRowIdRef, setSelectedRowId],
  )

  const setNextPreferredId = useCallback((id: string | undefined) => {
    nextPreferredIdRef.current = id
  }, [])

  useEffect(() => {
    const preferredId = nextPreferredIdRef.current
    nextPreferredIdRef.current = undefined
    void refreshFiles(false, source, false, preferredId)
  }, [source, refreshFiles])
  const reloadPatch = useCallback(() => {
    setPatchReloadTick((t) => t + 1)
  }, [])

  const resetPatch = useCallback(() => {
    loadedPatchKeyRef.current = undefined
    setPatch(undefined)
    setPatchError(undefined)
    setLoadingPatch(false)
    setHunkIndex(0)
  }, [])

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

    const sourceKey =
      source.mode === "working"
        ? "working"
        : source.mode === "stash"
          ? `stash:${source.oid}`
          : source.range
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
        hunkOffsets.length > 0 ? hunkOffsets : (diffRef.current?.getHunkRowOffsets() ?? [])
      if (offsets.length === 0) return
      const targetIdx = (hunkIndex + delta + offsets.length) % offsets.length
      setHunkIndex(targetIdx)
      diffScrollRef.current?.scrollTo(offsets[targetIdx]!)
    },
    [hunkIndex, hunkOffsets, diffRef, diffScrollRef],
  )

  return {
    files,
    workingFiles,
    mergeState,
    loadingFiles,
    activeEntry,
    setActiveEntry,
    patch,
    loadingPatch,
    patchError,
    patchReloadTick,
    reloadPatch,
    resetPatch,
    refreshFiles,
    setNextPreferredId,
    diffChunks,
    hunkOffsets,
    hunkCount,
    hunkIndex,
    setHunkIndex,
    jumpHunk,
  }
}


