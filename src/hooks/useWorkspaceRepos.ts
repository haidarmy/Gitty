import { watch, type FSWatcher } from "node:fs"
import { basename } from "node:path"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { resolveRepo } from "../git/exec"
import { loadWorkspaceRepos } from "../git/workspace"
import { shouldHandleWatchEvent } from "../git/watch"
import type {
  DiffSource,
  GitFileEntry,
  RepoContext,
  WorkspaceRepo,
} from "../git/types"
import type { RefreshFiles } from "./useRepoFiles"
import type { SetOverlay, ShowToast } from "./types"

export interface UseWorkspaceReposOptions {
  initialRepo: RepoContext
  repo: RepoContext
  setRepo: (repo: RepoContext) => void
  source: DiffSource
  files: readonly GitFileEntry[]
  refreshFiles: RefreshFiles
  reloadPatch: () => void
  onSwitchRepo: (item: WorkspaceRepo) => void
  blurInputs: () => void
  setOverlay: SetOverlay
  showToast: ShowToast
}

export interface WorkspaceReposApi {
  workspaceRepos: WorkspaceRepo[]
  refreshWorkspaceRepos: () => Promise<void>
  displayWorkspaceRepos: WorkspaceRepo[]
  activeWorkspaceRepo: WorkspaceRepo | undefined
  repoName: string
  handleSelectRepo: (item: WorkspaceRepo) => void
}

export function useWorkspaceRepos({
  initialRepo,
  repo,
  setRepo,
  source,
  files,
  refreshFiles,
  reloadPatch,
  onSwitchRepo,
  blurInputs,
  setOverlay,
  showToast,
}: UseWorkspaceReposOptions): WorkspaceReposApi {
  const [workspaceRepos, setWorkspaceRepos] = useState<WorkspaceRepo[]>(() => [
    {
      repo: initialRepo,
      label: basename(initialRepo.root) || initialRepo.root,
      kind: "root",
      changedCount: 0,
    },
  ])

  const reposReqRef = useRef<Promise<void> | null>(null)
  const repoRef = useRef(repo)
  repoRef.current = repo
  const refreshWorkspaceRepos = useCallback(async () => {
    if (reposReqRef.current) return reposReqRef.current
    const task = (async () => {
      try {
        const loaded = await loadWorkspaceRepos(repo.root)
        setWorkspaceRepos(loaded)
        // The branch in the bottom bar follows checkouts made here or in another terminal.
        const latest = await resolveRepo(repo.root)
        const current = repoRef.current
        if (current.root === latest.root && (current.branch !== latest.branch || current.headSha !== latest.headSha)) {
          setRepo(latest)
        }
      } catch {
        // Keep existing workspace repo list on transient git failure
      } finally {
        reposReqRef.current = null
      }
    })()
    reposReqRef.current = task
    return task
  }, [repo.root, setRepo])

  useEffect(() => {
    void refreshWorkspaceRepos()
  }, [refreshWorkspaceRepos])

  const watchRoot = workspaceRepos[0]?.repo.root ?? repo.root
  // Watch repo root for external file edits and git index/HEAD changes
  useEffect(() => {
    if (source.mode !== "working") return
    let closed = false
    let debounceTimer: ReturnType<typeof setTimeout> | undefined
    let pollTimer: ReturnType<typeof setInterval> | undefined
    let watcher: FSWatcher | undefined
    let inFlight = false
    let pending = false

    const runRefresh = async () => {
      if (closed) return
      if (inFlight) {
        pending = true
        return
      }
      inFlight = true
      try {
        await Promise.all([refreshFiles(true, source), refreshWorkspaceRepos()])
        if (!closed) {
          reloadPatch()
        }
      } finally {
        inFlight = false
        if (pending && !closed) {
          pending = false
          scheduleRefresh()
        }
      }
    }

    const scheduleRefresh = () => {
      if (closed) return
      clearTimeout(debounceTimer)
      debounceTimer = setTimeout(() => {
        debounceTimer = undefined
        void runRefresh()
      }, 150)
    }

    try {
      watcher = watch(watchRoot, { recursive: true }, (_eventType, filename) => {
        if (closed) return
        const name = typeof filename === "string" ? filename : filename ? String(filename) : null
        if (!shouldHandleWatchEvent(name)) return
        scheduleRefresh()
      })
      watcher.on("error", () => {
        // Keep TUI alive if watcher hits transient FS error
      })
    } catch {
      // ponytail: fallback poll when OS/FS lacks recursive fs.watch support
      pollTimer = setInterval(() => {
        void runRefresh()
      }, 2000)
    }

    return () => {
      closed = true
      clearTimeout(debounceTimer)
      clearInterval(pollTimer)
      watcher?.close()
    }
  }, [watchRoot, source, refreshFiles, refreshWorkspaceRepos, reloadPatch])

  const displayWorkspaceRepos = useMemo(() => {
    const activeCount = new Set(files.map((f) => f.path)).size
    return workspaceRepos.map((item) =>
      item.repo.root === repo.root ? { ...item, changedCount: activeCount } : item,
    )
  }, [files, repo.root, workspaceRepos])

  const activeWorkspaceRepo = useMemo(
    () => displayWorkspaceRepos.find((r) => r.repo.root === repo.root),
    [displayWorkspaceRepos, repo.root],
  )

  const repoName = useMemo(() => {
    const base = basename(repo.root) || repo.root
    if (activeWorkspaceRepo?.kind === "submodule") {
      const rootLabel = displayWorkspaceRepos[0]?.label
      return rootLabel ? `${rootLabel}/${activeWorkspaceRepo.label}` : activeWorkspaceRepo.label
    }
    return activeWorkspaceRepo?.label ?? base
  }, [activeWorkspaceRepo, displayWorkspaceRepos, repo.root])

  const handleSelectRepo = useCallback(
    (item: WorkspaceRepo) => {
      setOverlay(null)
      if (item.repo.root === repo.root) {
        return
      }
      blurInputs()
      onSwitchRepo(item)
      setRepo(item.repo)
      showToast(
        item.kind === "submodule"
          ? `Switched to submodule ${item.label}`
          : `Switched to ${item.label}`,
        "success",
      )
    },
    [blurInputs, onSwitchRepo, repo.root, setOverlay, setRepo, showToast],
  )

  return {
    workspaceRepos,
    refreshWorkspaceRepos,
    displayWorkspaceRepos,
    activeWorkspaceRepo,
    repoName,
    handleSelectRepo,
  }
}
