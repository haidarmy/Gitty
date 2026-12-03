import { useCallback, useEffect, useMemo, useState } from "react"
import { loadBranches, switchBranch } from "../git/branches"
import type { GitBranchItem, MergeState } from "../git/types"
import { filterBranches } from "../tree/branches"
import type { SetOverlay, ShowToast } from "./types"

export interface UseBranchPickerOptions {
  repoRoot: string
  mergeState: MergeState | undefined
  setOverlay: SetOverlay
  showToast: ShowToast
  blurInputs: () => void
  refreshFiles: () => Promise<void> | void
  refreshWorkspaceRepos: () => Promise<void>
}

export interface BranchPickerApi {
  branchOptions: GitBranchItem[]
  branchQuery: string
  setBranchQuery: (query: string) => void
  branchSelectedIndex: number
  setBranchSelectedIndex: (value: number | ((prev: number) => number)) => void
  loadingBranches: boolean
  openBranchPicker: () => Promise<void>
  handleSelectBranch: (branch: GitBranchItem) => Promise<void>
}

export function useBranchPicker({
  repoRoot,
  mergeState,
  setOverlay,
  showToast,
  blurInputs,
  refreshFiles,
  refreshWorkspaceRepos,
}: UseBranchPickerOptions): BranchPickerApi {
  const [branches, setBranches] = useState<GitBranchItem[]>([])
  const [branchQuery, setBranchQuery] = useState("")
  const [branchSelectedIndex, setBranchSelectedIndex] = useState(0)
  const [loadingBranches, setLoadingBranches] = useState(false)

  const branchOptions = useMemo(() => filterBranches(branches, branchQuery), [branches, branchQuery])

  useEffect(() => {
    if (branchSelectedIndex >= branchOptions.length) {
      setBranchSelectedIndex(Math.max(0, branchOptions.length - 1))
    }
  }, [branchOptions.length, branchSelectedIndex])

  const openBranchPicker = useCallback(async () => {
    if (mergeState) {
      showToast(`Finish the ${mergeState.kind} before switching branch`, "error")
      return
    }
    blurInputs()
    setBranchQuery("")
    setBranchSelectedIndex(0)
    setOverlay({ kind: "branch-picker" })
    setLoadingBranches(true)
    try {
      setBranches(await loadBranches(repoRoot))
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error")
    } finally {
      setLoadingBranches(false)
    }
  }, [blurInputs, mergeState, repoRoot, setOverlay, showToast])

  const handleSelectBranch = useCallback(
    async (branch: GitBranchItem) => {
      setOverlay(null)
      if (branch.current) {
        showToast(`Already on ${branch.name}`)
        return
      }
      try {
        await switchBranch(repoRoot, branch.name, branch.remote)
        showToast(`Switched to ${branch.name}`)
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err), "error")
      }
      await Promise.all([refreshFiles(), refreshWorkspaceRepos()])
    },
    [refreshFiles, refreshWorkspaceRepos, repoRoot, setOverlay, showToast],
  )

  return {
    branchOptions,
    branchQuery,
    setBranchQuery,
    branchSelectedIndex,
    setBranchSelectedIndex,
    loadingBranches,
    openBranchPicker,
    handleSelectBranch,
  }
}
