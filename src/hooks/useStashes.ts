import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { applyStash, dropStash, loadStashes, popStash, renameStash, stashSource } from "../git/stash"
import type { DiffSource, GitFileEntry, GitStashItem } from "../git/types"
import { loadUserConfig, saveUserConfig } from "../icons"
import type { FocusPane } from "../keyboard/types"
import { resolveCommitGraphLayout, type CommitGraphLayout } from "../tree/commitGraph"
import { buildStashPickerRows } from "../tree/rows"
import type { StashPickerRow } from "../tree/types"
import type { OverlayState, SetOverlay, ShowToast } from "./types"
import type { RefreshFiles } from "./useRepoFiles"
import { useStashFileActions, type StashFileActionsApi } from "./useStashFileActions"
import { useStashTree, type StashTreeApi } from "./useStashTree"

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

export interface UseStashesOptions {
  repoRoot: string
  source: DiffSource
  files: readonly GitFileEntry[]
  overlay: OverlayState
  focusPane: FocusPane
  sidebarVisible: boolean
  setSource: (source: DiffSource) => void
  setOverlay: SetOverlay
  setFocusPane: (pane: FocusPane) => void
  setSidebarOverride: (value: boolean | null) => void
  blurInputs: () => void
  refreshFiles: RefreshFiles
  setNextPreferredId: (id: string | undefined) => void
  reloadPatch: () => void
  showToast: ShowToast
}

export interface StashesApi extends StashFileActionsApi, Pick<StashTreeApi, "toggleStashExpanded" | "toggleStashDir"> {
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
  layout: CommitGraphLayout
  /** True while the sidebar stash section is expanded. */
  panelOpen: boolean
  searchFocused: boolean
  setSearchFocused: (focused: boolean) => void
  /** Opens or closes the list in the chosen layout. */
  openStashPicker: () => Promise<void>
  closeStashes: () => void
  focusStashes: () => void
  toggleStashLayout: () => void
  /** Returns to the list from a menu, rename or drop modal. */
  backToStashes: () => void
  openStashActions: (stash: GitStashItem) => void
  openStashFile: (stash: GitStashItem, entry: GitFileEntry, keepPickerOpen?: boolean) => void
  quitStashMode: () => void
  runStashAction: (stash: GitStashItem, actionId: StashActionId) => Promise<void>
  submitRename: () => Promise<void>
  confirmDrop: () => Promise<void>
}

export function useStashes({
  repoRoot,
  source,
  files,
  overlay,
  focusPane,
  sidebarVisible,
  setSource,
  setOverlay,
  setFocusPane,
  setSidebarOverride,
  blurInputs,
  refreshFiles,
  setNextPreferredId,
  reloadPatch,
  showToast,
}: UseStashesOptions): StashesApi {
  const stashFileActions = useStashFileActions({ repoRoot, source, setSource, setOverlay, setNextPreferredId, showToast })
  const tree = useStashTree(repoRoot, showToast)
  const [stashes, setStashes] = useState<GitStashItem[]>([])
  const [loadingStashes, setLoadingStashes] = useState<boolean>(false)
  const [stashQuery, setStashQuery] = useState<string>("")
  const [stashSelectedIndex, setStashSelectedIndex] = useState<number>(0)
  const [actionQuery, setActionQuery] = useState<string>("")
  const [actionSelectedIndex, setActionSelectedIndex] = useState<number>(0)
  const [renameValue, setRenameValue] = useState<string>("")
  const [layout, setLayout] = useState<CommitGraphLayout>(() => resolveCommitGraphLayout(loadUserConfig().stashLayout))
  const [panelOpen, setPanelOpen] = useState(false)
  const [searchActive, setSearchActive] = useState(false)

  const stashReqIdRef = useRef<number>(0)
  const mutatingRef = useRef<boolean>(false)
  const panelOpenRef = useRef(false)
  const forcedSidebarRef = useRef(false)
  const rootRef = useRef(repoRoot)
  panelOpenRef.current = panelOpen

  const searchFocused =
    searchActive && (overlay?.kind === "stash-picker" || (panelOpen && focusPane === "stashes" && !overlay))

  useEffect(() => {
    stashReqIdRef.current++
    tree.reset()
    setStashes([])
    setLoadingStashes(false)
    setStashQuery("")
    setStashSelectedIndex(0)
    setActionQuery("")
    setActionSelectedIndex(0)
    setRenameValue("")
  }, [repoRoot, tree.reset])

  const stashRows = useMemo(
    () =>
      buildStashPickerRows(stashes, {
        query: stashQuery,
        expandedStashes: tree.expandedStashes,
        stashFilesByOid: tree.stashFilesByOid,
        loadingStashOids: tree.loadingStashOids,
        collapsedDirs: tree.collapsedStashDirs,
      }),
    [stashes, stashQuery, tree.expandedStashes, tree.stashFilesByOid, tree.loadingStashOids, tree.collapsedStashDirs],
  )

  const filteredActions = useMemo(() => {
    const q = actionQuery.trim().toLowerCase()
    if (!q) return [...STASH_ACTION_ITEMS]
    return STASH_ACTION_ITEMS.filter(
      (item) => item.label.toLowerCase().includes(q) || item.detail.toLowerCase().includes(q),
    )
  }, [actionQuery])

  useEffect(() => {
    if (stashSelectedIndex >= stashRows.length) setStashSelectedIndex(Math.max(0, stashRows.length - 1))
  }, [stashRows.length, stashSelectedIndex])
  useEffect(() => {
    if (actionSelectedIndex >= filteredActions.length) {
      setActionSelectedIndex(Math.max(0, filteredActions.length - 1))
    }
  }, [actionSelectedIndex, filteredActions.length])

  const reloadStashes = useCallback(
    async (silent = false): Promise<GitStashItem[]> => {
      const reqId = ++stashReqIdRef.current
      if (!silent) setLoadingStashes(true)
      try {
        const loaded = await loadStashes(repoRoot)
        if (reqId !== stashReqIdRef.current) return loaded
        setStashes(loaded)
        tree.prune(loaded)
        return loaded
      } catch (err) {
        if (reqId === stashReqIdRef.current && !silent) {
          showToast(err instanceof Error ? err.message : String(err), "error")
        }
        return []
      } finally {
        // A silent reload can supersede a visible one, so the newest request clears the indicator either way.
        if (reqId === stashReqIdRef.current) setLoadingStashes(false)
      }
    },
    [repoRoot, showToast, tree.prune],
  )

  const closeStashes = useCallback(() => {
    setSearchActive(false)
    setOverlay((prev) => (prev?.kind === "stash-picker" ? null : prev))
    if (!panelOpenRef.current) return
    panelOpenRef.current = false
    setPanelOpen(false)
    if (forcedSidebarRef.current) {
      forcedSidebarRef.current = false
      setSidebarOverride(null)
      setFocusPane("diff")
    } else if (focusPane === "stashes") {
      setFocusPane("sidebar")
    }
  }, [focusPane, setFocusPane, setOverlay, setSidebarOverride])

  const focusStashes = useCallback(() => {
    blurInputs()
    setFocusPane("stashes")
  }, [blurInputs, setFocusPane])

  const openIn = useCallback(
    async (target: CommitGraphLayout) => {
      blurInputs()
      setSearchActive(false)
      if (target === "modal") {
        setOverlay({ kind: "stash-picker" })
      } else {
        panelOpenRef.current = true
        setPanelOpen(true)
        setOverlay(null)
        if (!sidebarVisible) {
          forcedSidebarRef.current = true
          setSidebarOverride(true)
        }
        setFocusPane("stashes")
      }
      await reloadStashes(false)
    },
    [blurInputs, reloadStashes, setFocusPane, setOverlay, setSidebarOverride, sidebarVisible],
  )

  const openStashPicker = useCallback(async () => {
    if (panelOpen || overlay?.kind === "stash-picker") closeStashes()
    else await openIn(layout)
  }, [closeStashes, layout, openIn, overlay, panelOpen])

  const toggleStashLayout = useCallback(() => {
    const next: CommitGraphLayout = layout === "sidebar" ? "modal" : "sidebar"
    const wasOpen = panelOpen || overlay?.kind === "stash-picker"
    setLayout(next)
    saveUserConfig({ stashLayout: next })
    showToast(`Stash layout: ${next}`)
    if (!wasOpen) return
    closeStashes()
    void openIn(next)
  }, [closeStashes, layout, openIn, overlay, panelOpen, showToast])

  const backToStashes = useCallback(() => {
    setOverlay(panelOpenRef.current ? null : { kind: "stash-picker" })
  }, [setOverlay])

  // Another repository has its own stashes.
  useEffect(() => {
    if (rootRef.current === repoRoot) return
    rootRef.current = repoRoot
    closeStashes()
  }, [closeStashes, repoRoot])

  // The section stays open while working, so follow stashes made here or in another terminal.
  useEffect(() => {
    if (panelOpenRef.current && source.mode === "working") void reloadStashes(true)
  }, [files, reloadStashes, source.mode])

  const openStashActions = useCallback(
    (stash: GitStashItem) => {
      setActionQuery("")
      setActionSelectedIndex(0)
      setOverlay({ kind: "stash-actions", stash })
    },
    [setOverlay],
  )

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
        const res = actionId === "pop" ? await popStash(repoRoot, stash) : await applyStash(repoRoot, stash)
        setOverlay(null)
        if (source.mode !== "working") {
          setSource({ mode: "working" })
        } else {
          await refreshFiles(true)
          reloadPatch()
        }
        void reloadStashes(true)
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
      backToStashes()
      showToast(`Renamed stash to "${clean}"`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error")
      await reloadStashes(true)
    } finally {
      mutatingRef.current = false
    }
  }, [backToStashes, overlay, reloadStashes, renameValue, repoRoot, setSource, showToast, source])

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
      backToStashes()
      showToast(`Dropped ${target.ref}`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error")
      await reloadStashes(true)
    } finally {
      mutatingRef.current = false
    }
  }, [backToStashes, overlay, reloadStashes, repoRoot, setSource, showToast, source])

  return {
    ...stashFileActions,
    stashes, stashRows, loadingStashes, stashQuery, setStashQuery, stashSelectedIndex, setStashSelectedIndex,
    filteredActions, actionQuery, setActionQuery, actionSelectedIndex, setActionSelectedIndex,
    renameValue, setRenameValue, layout, panelOpen, searchFocused, setSearchFocused: setSearchActive,
    openStashPicker, closeStashes, focusStashes, toggleStashLayout, backToStashes, openStashActions,
    toggleStashExpanded: tree.toggleStashExpanded, toggleStashDir: tree.toggleStashDir,
    openStashFile, quitStashMode, runStashAction, submitRename, confirmDrop,
  }
}
