import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react"
import {
  applyStash,
  dropStash,
  formatStashLabel,
  loadStashFiles,
  loadStashes,
  popStash,
  renameStash,
} from "../git/stash"
import type { DiffSource, GitFileEntry, GitStashItem } from "../git/types"
import { buildStashPickerRows } from "../tree/rows"
import type { StashPickerRow } from "../tree/types"
import type { OverlayState, SetOverlay, ShowToast } from "./types"
import type { RefreshFiles } from "./useRepoFiles"
import { useStashFileActions, type StashFileActionsApi } from "./useStashFileActions"
export type StashActionId = "open" | "apply" | "pop" | "rename" | "drop"

export interface StashActionItem {
  id: StashActionId
  label: string
  detail: string
  destructive?: boolean
}

export const STASH_ACTION_ITEMS: readonly StashActionItem[] = [
  { id: "open", label: "Open all changes", detail: "Inspect stash diff" },
  { id: "apply", label: "Apply stash", detail: "Apply & keep stash" },
  { id: "pop", label: "Pop stash", detail: "Apply & drop stash" },
  { id: "rename", label: "Rename stash...", detail: "Update message" },
  { id: "drop", label: "Drop stash...", detail: "Delete stash", destructive: true },
]

function setMembership(
  setter: Dispatch<SetStateAction<Set<string>>>,
  value: string,
  included: boolean,
) {
  setter((prev) => {
    if (prev.has(value) === included) return prev
    const next = new Set(prev)
    if (included) next.add(value)
    else next.delete(value)
    return next
  })
}

function stashSource(stash: GitStashItem): Extract<DiffSource, { mode: "stash" }> {
  return {
    mode: "stash",
    ref: stash.ref,
    oid: stash.oid,
    label: formatStashLabel(stash),
  }
}

export interface UseStashesOptions {
  repoRoot: string
  source: DiffSource
  setSource: (source: DiffSource) => void
  overlay: OverlayState
  setOverlay: SetOverlay
  blurInputs: () => void
  refreshFiles: RefreshFiles
  setNextPreferredId: (id: string | undefined) => void
  reloadPatch: () => void
  showToast: ShowToast
}

export interface StashesApi extends StashFileActionsApi {
  stashes: GitStashItem[]
  stashRows: StashPickerRow[]
  loadingStashes: boolean
  stashQuery: string
  setStashQuery: (query: string) => void
  stashSelectedIndex: number
  setStashSelectedIndex: (value: number | ((prev: number) => number)) => void
  filteredActions: StashActionItem[]
  actionQuery: string
  setActionQuery: (query: string) => void
  actionSelectedIndex: number
  setActionSelectedIndex: (value: number | ((prev: number) => number)) => void
  renameValue: string
  setRenameValue: (value: string) => void
  openStashPicker: () => Promise<void>
  openStashActions: (stash: GitStashItem) => void
  toggleStashExpanded: (stash: GitStashItem) => Promise<void>
  toggleStashDir: (oid: string, dirPath: string) => void
  openStashFile: (stash: GitStashItem, entry: GitFileEntry, keepPickerOpen?: boolean) => void
  quitStashMode: () => void
  runStashAction: (stash: GitStashItem, actionId: StashActionId) => Promise<void>
  submitRename: () => Promise<void>
  confirmDrop: () => Promise<void>
}

export function useStashes({
  repoRoot,
  source,
  setSource,
  overlay,
  setOverlay,
  blurInputs,
  refreshFiles,
  setNextPreferredId,
  reloadPatch,
  showToast,
}: UseStashesOptions): StashesApi {
  const stashFileActions = useStashFileActions({ repoRoot, source, setSource, setOverlay, setNextPreferredId, showToast })
  const [stashes, setStashes] = useState<GitStashItem[]>([])
  const [loadingStashes, setLoadingStashes] = useState<boolean>(false)
  const [stashQuery, setStashQuery] = useState<string>("")
  const [stashSelectedIndex, setStashSelectedIndex] = useState<number>(0)
  const [expandedStashes, setExpandedStashes] = useState<Set<string>>(() => new Set())
  const [stashFilesByOid, setStashFilesByOid] = useState<Record<string, GitFileEntry[]>>({})
  const [loadingStashOids, setLoadingStashOids] = useState<Set<string>>(() => new Set())
  const [collapsedStashDirs, setCollapsedStashDirs] = useState<Set<string>>(() => new Set())
  const [actionQuery, setActionQuery] = useState<string>("")
  const [actionSelectedIndex, setActionSelectedIndex] = useState<number>(0)
  const [renameValue, setRenameValue] = useState<string>("")

  const stashReqIdRef = useRef<number>(0)
  const stashFilesReqIdRef = useRef<number>(0)
  const mutatingRef = useRef<boolean>(false)

  useEffect(() => {
    stashReqIdRef.current++
    stashFilesReqIdRef.current++
    setStashes([])
    setLoadingStashes(false)
    setStashQuery("")
    setStashSelectedIndex(0)
    setExpandedStashes(new Set())
    setStashFilesByOid({})
    setLoadingStashOids(new Set())
    setCollapsedStashDirs(new Set())
    setActionQuery("")
    setActionSelectedIndex(0)
    setRenameValue("")
  }, [repoRoot])
  const stashRows = useMemo(
    () =>
      buildStashPickerRows(stashes, {
        query: stashQuery,
        expandedStashes,
        stashFilesByOid,
        loadingStashOids,
        collapsedDirs: collapsedStashDirs,
      }),
    [stashes, stashQuery, expandedStashes, stashFilesByOid, loadingStashOids, collapsedStashDirs],
  )

  const filteredActions = useMemo(() => {
    const q = actionQuery.trim().toLowerCase()
    if (!q) return [...STASH_ACTION_ITEMS]
    return STASH_ACTION_ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.detail.toLowerCase().includes(q),
    )
  }, [actionQuery])

  useEffect(() => {
    if (stashSelectedIndex >= stashRows.length) {
      setStashSelectedIndex(Math.max(0, stashRows.length - 1))
    }
  }, [stashRows.length, stashSelectedIndex])
  useEffect(() => {
    if (actionSelectedIndex >= filteredActions.length) {
      setActionSelectedIndex(Math.max(0, filteredActions.length - 1))
    }
  }, [actionSelectedIndex, filteredActions.length])

  const reloadStashes = useCallback(
    async (silent = false): Promise<GitStashItem[]> => {
      const reqId = ++stashReqIdRef.current
      if (!silent) {
        setLoadingStashes(true)
      }
      try {
        const loaded = await loadStashes(repoRoot)
        if (reqId !== stashReqIdRef.current) return loaded
        setStashes(loaded)
        const validOids = new Set(loaded.map((s) => s.oid))
        setExpandedStashes((prev) => {
          const next = new Set([...prev].filter((oid) => validOids.has(oid)))
          return next.size === prev.size ? prev : next
        })
        setStashFilesByOid((prev) => {
          const entries = Object.entries(prev).filter(([oid]) => validOids.has(oid))
          return entries.length === Object.keys(prev).length ? prev : Object.fromEntries(entries)
        })
        setCollapsedStashDirs((prev) => {
          const next = new Set([...prev].filter((k) => validOids.has(k.slice(0, k.indexOf(":")))))
          return next.size === prev.size ? prev : next
        })
        return loaded
      } catch (err) {
        if (reqId === stashReqIdRef.current && !silent) {
          showToast(err instanceof Error ? err.message : String(err), "error")
        }
        return []
      } finally {
        if (!silent && reqId === stashReqIdRef.current) {
          setLoadingStashes(false)
        }
      }
    },
    [repoRoot, showToast],
  )

  const openStashPicker = useCallback(async () => {
    blurInputs()
    setStashQuery("")
    setStashSelectedIndex(0)
    setOverlay({ kind: "stash-picker" })
    await reloadStashes(false)
  }, [blurInputs, reloadStashes, setOverlay])

  const openStashActions = useCallback(
    (stash: GitStashItem) => {
      setActionQuery("")
      setActionSelectedIndex(0)
      setOverlay({ kind: "stash-actions", stash })
    },
    [setOverlay],
  )

  const toggleStashExpanded = useCallback(
    async (stash: GitStashItem) => {
      if (expandedStashes.has(stash.oid)) {
        setMembership(setExpandedStashes, stash.oid, false)
        return
      }
      setMembership(setExpandedStashes, stash.oid, true)
      if (stashFilesByOid[stash.oid] || loadingStashOids.has(stash.oid)) return

      const reqId = stashFilesReqIdRef.current
      setMembership(setLoadingStashOids, stash.oid, true)
      try {
        const entries = await loadStashFiles(repoRoot, stashSource(stash))
        if (reqId !== stashFilesReqIdRef.current) return
        setStashFilesByOid((prev) => ({ ...prev, [stash.oid]: entries }))
      } catch (err) {
        if (reqId !== stashFilesReqIdRef.current) return
        showToast(err instanceof Error ? err.message : String(err), "error")
        setMembership(setExpandedStashes, stash.oid, false)
      } finally {
        if (reqId === stashFilesReqIdRef.current) {
          setMembership(setLoadingStashOids, stash.oid, false)
        }
      }
    },
    [expandedStashes, loadingStashOids, repoRoot, showToast, stashFilesByOid],
  )

  const toggleStashDir = useCallback((oid: string, dirPath: string) => {
    const key = `${oid}:${dirPath}`
    setCollapsedStashDirs((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }, [])


  const openStashFile = useCallback(
    (stash: GitStashItem, entry: GitFileEntry, keepPickerOpen = false) => {
      if (!keepPickerOpen) setOverlay(null)
      setNextPreferredId(entry.id)
      setSource(stashSource(stash))
      showToast(`Viewing ${stash.ref}: ${entry.path}`)
    },
    [setNextPreferredId, setOverlay, setSource, showToast],
  )

  const quitStashMode = useCallback(() => {
    setSource({ mode: "working" })
    showToast("Returned to Working Tree")
  }, [setSource, showToast])

  const runStashAction = useCallback(
    async (stash: GitStashItem, actionId: StashActionId) => {
      if (actionId === "open") {
        setOverlay(null)
        setSource(stashSource(stash))
        showToast(`Viewing ${stash.ref}`)
        return
      }
      if (actionId === "rename") {
        setRenameValue(stash.message)
        setOverlay({ kind: "stash-rename", stash })
        return
      }
      if (actionId === "drop") {
        setOverlay({ kind: "stash-drop", stash })
        return
      }

      if (mutatingRef.current) return
      mutatingRef.current = true
      try {
        const res =
          actionId === "pop" ? await popStash(repoRoot, stash) : await applyStash(repoRoot, stash)
        setOverlay(null)
        if (source.mode !== "working") {
          setSource({ mode: "working" })
        } else {
          await refreshFiles(true)
          reloadPatch()
        }
        const verb = actionId === "pop" ? "Popped" : "Applied"
        if (res.conflicted) {
          showToast(
            `${verb} ${stash.ref} with conflicts${actionId === "pop" ? " (stash kept)" : ""} — resolve in MERGE CHANGES`,
            "error",
          )
        } else {
          showToast(`${verb} ${stash.ref}`)
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err), "error")
        await reloadStashes(true)
      } finally {
        mutatingRef.current = false
      }
    },
    [refreshFiles, reloadPatch, reloadStashes, repoRoot, setOverlay, setSource, showToast, source.mode],
  )

  const submitRename = useCallback(async () => {
    if (overlay?.kind !== "stash-rename" || mutatingRef.current) return
    const target = overlay.stash
    mutatingRef.current = true
    try {
      const clean = await renameStash(repoRoot, target, renameValue)
      const next = await reloadStashes(true)
      setStashQuery("")
      setStashSelectedIndex(0)
      if (source.mode === "stash" && source.oid === target.oid && next[0]) {
        setSource(stashSource(next[0]))
      }
      setOverlay({ kind: "stash-picker" })
      showToast(`Renamed stash to "${clean}"`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error")
      await reloadStashes(true)
    } finally {
      mutatingRef.current = false
    }
  }, [overlay, reloadStashes, renameValue, repoRoot, setOverlay, setSource, showToast, source])

  const confirmDrop = useCallback(async () => {
    if (overlay?.kind !== "stash-drop" || mutatingRef.current) return
    const target = overlay.stash
    mutatingRef.current = true
    try {
      await dropStash(repoRoot, target)
      if (source.mode === "stash" && source.oid === target.oid) {
        setSource({ mode: "working" })
      }
      const next = await reloadStashes(true)
      setStashSelectedIndex(Math.min(target.index, Math.max(0, next.length - 1)))
      setOverlay({ kind: "stash-picker" })
      showToast(`Dropped ${target.ref}`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error")
      await reloadStashes(true)
    } finally {
      mutatingRef.current = false
    }
  }, [overlay, reloadStashes, repoRoot, setOverlay, setSource, showToast, source])

  return {
    ...stashFileActions,
    stashes,
    stashRows,
    loadingStashes,
    stashQuery,
    setStashQuery,
    stashSelectedIndex,
    setStashSelectedIndex,
    filteredActions,
    actionQuery,
    setActionQuery,
    actionSelectedIndex,
    setActionSelectedIndex,
    renameValue,
    setRenameValue,
    openStashPicker,
    openStashActions,
    toggleStashExpanded,
    toggleStashDir,
    openStashFile,
    quitStashMode,
    runStashAction,
    submitRename,
    confirmDrop,
  }
}
