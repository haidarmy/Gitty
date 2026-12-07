import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { resolveRepo } from "../git/exec"
import { checkoutCommit, cherryPickCommit, commitSource, loadCommitGraph, loadCommitMessage } from "../git/history"
import type { DiffSource, GitCommitGraphItem, GitFileEntry, RepoContext } from "../git/types"
import { loadUserConfig, saveUserConfig } from "../icons"
import type { FocusPane } from "../keyboard/types"
import {
  filterCommits,
  needsConfirmation,
  resolveCommitGraphLayout,
  stepCommit,
  type CommitGraphAction,
  type CommitGraphLayout,
} from "../tree/commitGraph"
import type { GraphRow } from "../tree/types"
import type { OverlayState, SetOverlay, ShowToast } from "./types"
import { useCommitTree, type CommitTreeApi } from "./useCommitTree"
import type { RefreshFiles } from "./useRepoFiles"
import { errorMessage } from "../tree/toast"

export interface UseCommitGraphOptions {
  repo: RepoContext
  source: DiffSource
  files: readonly GitFileEntry[]
  overlay: OverlayState
  focusPane: FocusPane
  sidebarVisible: boolean
  setRepo: (repo: RepoContext) => void
  setHasCommits: (hasCommits: boolean) => void
  setSource: (source: DiffSource) => void
  setNextPreferredId: (id: string | undefined) => void
  setOverlay: SetOverlay
  setFocusPane: (pane: FocusPane) => void
  setSidebarOverride: (value: boolean | null) => void
  blurInputs: () => void
  refreshFiles: RefreshFiles
  reloadPatch: () => void
  copyText: (text: string, successMessage: string) => void
  showToast: ShowToast
}

export interface CommitGraphApi extends Omit<CommitTreeApi, "reset"> {
  commits: GitCommitGraphItem[]
  filtered: GitCommitGraphItem[]
  query: string
  setQuery: (query: string) => void
  searchFocused: boolean
  setSearchFocused: (focused: boolean) => void
  selectedSha: string | undefined
  /** The highlighted row of the sidebar graph: a commit or one of its files. */
  selectedRowId: string | undefined
  selectRow: (row: GraphRow) => void
  /** Enter: the sidebar acts on the row (view, fold, open file); the modal views the commit. */
  activateSelected: () => void
  selectCommit: (commit: GitCommitGraphItem) => void
  moveSelection: (delta: number) => void
  viewSelected: () => void
  loading: boolean
  hasMore: boolean
  loadMore: () => Promise<void>
  layout: CommitGraphLayout
  toggleLayout: () => void
  /** True while the sidebar graph section is expanded. */
  historyOpen: boolean
  focusHistory: () => void
  toggleCommitGraph: () => void
  closeGraph: () => void
  openMenu: (commit: GitCommitGraphItem, x: number, y: number) => void
  /** Returns to the graph from its menu or confirm modal. */
  backToGraph: () => void
  requestAction: (commit: GitCommitGraphItem, action: CommitGraphAction) => void
  confirmAction: (commit: GitCommitGraphItem, action: "checkout" | "cherry-pick") => Promise<void>
}

const PAGE_SIZE = 100
const WORKING_SOURCE: DiffSource = { mode: "working" }

export function useCommitGraph({
  repo, source, files, overlay, focusPane, sidebarVisible, setRepo, setHasCommits, setSource, setNextPreferredId, setOverlay,
  setFocusPane, setSidebarOverride, blurInputs, refreshFiles, reloadPatch, copyText, showToast,
}: UseCommitGraphOptions): CommitGraphApi {
  const [commits, setCommits] = useState<GitCommitGraphItem[]>([])
  const [query, setQueryState] = useState("")
  const [searchActive, setSearchActive] = useState(false)
  const [selectedSha, setSelectedSha] = useState<string | undefined>(undefined)
  const [selectedRowId, setSelectedRowId] = useState<string | undefined>(undefined)
  const [loading, setLoading] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [layout, setLayout] = useState<CommitGraphLayout>(() =>
    resolveCommitGraphLayout(loadUserConfig().commitGraphLayout),
  )
  const generationRef = useRef(0)
  const loadingRef = useRef(false)
  const mutatingRef = useRef(false)
  const forcedSidebarRef = useRef(false)
  const rootRef = useRef(repo.root)
  const commitCountRef = useRef(0)
  const selectedShaRef = useRef<string | undefined>(undefined)
  const selectedRowIdRef = useRef<string | undefined>(undefined)
  const historyOpenRef = useRef(false)

  historyOpenRef.current = historyOpen
  commitCountRef.current = commits.length
  const filtered = useMemo(() => filterCommits(commits, query), [commits, query])
  const searchFocused = searchActive && (overlay?.kind === "commit-graph" || (historyOpen && focusPane === "history" && !overlay))

  const tree = useCommitTree({ repoRoot: repo.root, commits: filtered, source, setSource, setNextPreferredId, showToast })

  const select = useCallback((sha: string | undefined, rowId = sha && `commit:${sha}`) => {
    selectedShaRef.current = sha
    selectedRowIdRef.current = rowId
    setSelectedSha(sha)
    setSelectedRowId(rowId)
  }, [])

  const selectRow = useCallback((row: GraphRow) => select(row.commit.sha, row.id), [select])

  const selectCommit = useCallback((commit: GitCommitGraphItem) => {
    select(commit.sha)
  }, [select])

  /** Always reads from the newest commit, so graph lanes stay connected across pages. */
  const load = useCallback(async (root: string, count: number, silent = false) => {
    const generation = ++generationRef.current
    loadingRef.current = true
    if (!silent) setLoading(true)
    try {
      const page = await loadCommitGraph(root, 0, count)
      if (generation !== generationRef.current) return
      setCommits(page.commits)
      setHasMore(page.hasMore)
      if (!page.commits.some((commit) => commit.sha === selectedShaRef.current)) {
        select(page.commits[0]?.sha)
      }
    } catch (error) {
      if (generation === generationRef.current) showToast(errorMessage(error), "error", "Loading commits failed")
    } finally {
      if (generation === generationRef.current) {
        loadingRef.current = false
        setLoading(false)
      }
    }
  }, [select, showToast])

  const loadMore = useCallback(async () => {
    if (loadingRef.current || !hasMore) return
    await load(repo.root, commits.length + PAGE_SIZE)
  }, [commits.length, hasMore, load, repo.root])

  const closeGraph = useCallback(() => {
    setSearchActive(false)
    setOverlay((prev) => (prev?.kind.startsWith("commit-graph") ? null : prev))
    if (!historyOpenRef.current) return
    historyOpenRef.current = false
    setHistoryOpen(false)
    if (forcedSidebarRef.current) {
      forcedSidebarRef.current = false
      setSidebarOverride(null)
      setFocusPane("diff")
    } else if (focusPane === "history") {
      setFocusPane("sidebar")
    }
  }, [focusPane, setFocusPane, setOverlay, setSidebarOverride])

  const focusHistory = useCallback(() => {
    blurInputs()
    setFocusPane("history")
  }, [blurInputs, setFocusPane])

  const openIn = useCallback((target: CommitGraphLayout) => {
    blurInputs()
    setSearchActive(false)
    if (target === "modal") {
      setOverlay({ kind: "commit-graph" })
    } else {
      historyOpenRef.current = true
      setHistoryOpen(true)
      setOverlay(null)
      if (!sidebarVisible) {
        forcedSidebarRef.current = true
        setSidebarOverride(true)
      }
      setFocusPane("history")
    }
    void load(repo.root, Math.max(PAGE_SIZE, commits.length))
  }, [blurInputs, commits.length, load, repo.root, setFocusPane, setOverlay, setSidebarOverride, sidebarVisible])

  const toggleCommitGraph = useCallback(() => {
    if (historyOpen || overlay?.kind === "commit-graph") closeGraph()
    else openIn(layout)
  }, [closeGraph, historyOpen, layout, openIn, overlay])

  const toggleLayout = useCallback(() => {
    const next: CommitGraphLayout = layout === "sidebar" ? "modal" : "sidebar"
    const wasOpen = historyOpen || overlay?.kind === "commit-graph"
    setLayout(next)
    saveUserConfig({ commitGraphLayout: next })
    showToast(`Commit graph layout: ${next}`)
    if (!wasOpen) return
    closeGraph()
    openIn(next)
  }, [closeGraph, historyOpen, layout, openIn, overlay, showToast])

  // Another repository has its own history.
  useEffect(() => {
    if (rootRef.current === repo.root) return
    rootRef.current = repo.root
    generationRef.current++
    loadingRef.current = false
    setLoading(false)
    setCommits([])
    tree.reset()
    setHasMore(false)
    setQueryState("")
    select(undefined)
    closeGraph()
  }, [closeGraph, repo.root, select, tree.reset])

  // The panel stays open while working, so follow commits made here or in another terminal.
  useEffect(() => {
    if (!historyOpenRef.current || source.mode !== "working" || loadingRef.current) return
    void load(rootRef.current, Math.max(PAGE_SIZE, commitCountRef.current), true)
  }, [files, load, source.mode])

  const setQuery = useCallback((next: string) => {
    setQueryState(next)
    const matches = filterCommits(commits, next)
    if (matches.length > 0 && !matches.some((commit) => commit.sha === selectedShaRef.current)) {
      selectCommit(matches[0]!)
    }
  }, [commits, selectCommit])

  const moveSelection = useCallback((delta: number) => {
    if (historyOpenRef.current) {
      const at = tree.rows.findIndex((row) => row.id === selectedRowIdRef.current)
      const next = tree.rows[Math.max(0, Math.min(tree.rows.length - 1, at < 0 ? 0 : at + delta))]
      if (next) selectRow(next)
      if (delta > 0 && (!next || next === tree.rows[tree.rows.length - 1])) void loadMore()
      return
    }
    const next = stepCommit(filtered, selectedShaRef.current, delta)
    if (next) selectCommit(next)
    if (delta > 0 && (!next || next.sha === filtered[filtered.length - 1]?.sha)) void loadMore()
  }, [filtered, loadMore, selectCommit, selectRow, tree.rows])

  const viewSelected = useCallback(() => {
    const commit = filtered.find((item) => item.sha === selectedShaRef.current)
    if (!commit) return
    setSource(commitSource(commit))
    if (!historyOpenRef.current) closeGraph()
  }, [closeGraph, filtered, setSource])

  const activateSelected = useCallback(() => {
    const row = historyOpenRef.current ? tree.rows.find((item) => item.id === selectedRowIdRef.current) : undefined
    if (!row) viewSelected()
    else if (row.kind === "commit") tree.activateCommit(row.commit)
    else if (row.kind === "dir") tree.toggleCommitDir(row.commit.sha, row.dirPath)
    else if (row.kind === "file") tree.openCommitFile(row.commit, row.entry)
  }, [tree, viewSelected])

  const backToGraph = useCallback(() => {
    setOverlay(historyOpenRef.current ? null : { kind: "commit-graph" })
  }, [setOverlay])

  const openMenu = useCallback((commit: GitCommitGraphItem, x: number, y: number) => {
    selectCommit(commit)
    setOverlay({ kind: "commit-graph-menu", commit, x, y, selectedIndex: 0 })
  }, [selectCommit, setOverlay])

  const copyMessage = useCallback(async (sha: string) => {
    const root = repo.root
    try {
      const message = await loadCommitMessage(root, sha)
      if (root === rootRef.current) copyText(message, "Copied commit message")
    } catch (error) {
      if (root === rootRef.current) showToast(errorMessage(error), "error", "Copying commit message failed")
    }
  }, [copyText, repo.root, showToast])

  const requestAction = useCallback((commit: GitCommitGraphItem, action: CommitGraphAction) => {
    if (needsConfirmation(action)) {
      setOverlay({ kind: "commit-graph-confirm", commit, action })
      return
    }
    if (action === "compare-working") {
      setSource({
        mode: "ref",
        ref: commit.sha,
        range: commit.sha,
        label: `${commit.sha.slice(0, 7)} ↔ working tree`,
        kind: "commit",
      })
      setOverlay(null)
      return
    }
    backToGraph()
    if (action === "copy-hash") copyText(commit.sha, "Copied commit hash")
    else void copyMessage(commit.sha)
  }, [backToGraph, copyMessage, copyText, setOverlay, setSource])

  /** Reloads repo state after Git moved HEAD; false when the user switched repos meanwhile. */
  const syncWorkingTree = useCallback(async (root: string): Promise<boolean> => {
    if (root !== rootRef.current) return false
    const updatedRepo = await resolveRepo(root)
    if (root !== rootRef.current) return false
    setRepo(updatedRepo)
    setHasCommits(updatedRepo.hasCommits)
    setSource(WORKING_SOURCE)
    await refreshFiles(false, WORKING_SOURCE)
    if (root !== rootRef.current) return false
    reloadPatch()
    if (historyOpenRef.current) void load(root, PAGE_SIZE)
    else closeGraph()
    return true
  }, [closeGraph, load, refreshFiles, reloadPatch, setHasCommits, setRepo, setSource])

  const confirmAction = useCallback(async (commit: GitCommitGraphItem, action: "checkout" | "cherry-pick") => {
    if (mutatingRef.current) return
    mutatingRef.current = true
    setOverlay(null)
    const root = repo.root
    const isCherryPick = action === "cherry-pick"
    try {
      if (isCherryPick) await cherryPickCommit(root, commit.sha)
      else await checkoutCommit(root, commit.sha)
      if (await syncWorkingTree(root)) {
        showToast(`${isCherryPick ? "Cherry-picked" : "Checked out"} ${commit.sha.slice(0, 7)}`, "success")
      }
    } catch (error) {
      if (root !== rootRef.current) return
      if (isCherryPick) {
        // A conflicted cherry-pick leaves files to resolve, so show them with Git's own error.
        await syncWorkingTree(root).catch(() => false)
      } else {
        backToGraph()
      }
      showToast(errorMessage(error), "error", isCherryPick ? "Cherry pick failed" : "Checkout failed")
    } finally {
      mutatingRef.current = false
    }
  }, [backToGraph, repo.root, setOverlay, showToast, syncWorkingTree])

  return {
    commits, filtered, query, setQuery, searchFocused, setSearchFocused: setSearchActive, selectedSha,
    selectedRowId, selectRow, activateSelected, rows: tree.rows,
    activateCommit: tree.activateCommit, toggleCommitExpanded: tree.toggleCommitExpanded,
    toggleCommitDir: tree.toggleCommitDir, openCommitFile: tree.openCommitFile, selectCommit, moveSelection, viewSelected, loading, hasMore, loadMore, layout, toggleLayout,
    historyOpen, focusHistory, toggleCommitGraph, closeGraph, openMenu, backToGraph, requestAction,
    confirmAction,
  }
}
