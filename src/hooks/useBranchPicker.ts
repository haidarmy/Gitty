import { useCallback, useEffect, useMemo, useState } from "react"
import { loadBranches, switchBranch } from "../git/branches"
import type { GitBranchItem } from "../git/types"
import { filterBranches } from "../tree/branches"
import type { SetOverlay, ShowToast } from "./types"
import { errorMessage } from "../tree/toast"

export interface UseBranchPickerOptions {
  repoRoot: string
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
    blurInputs()
    setBranchQuery("")
    setBranchSelectedIndex(0)
    setBranches([])
    setOverlay({ kind: "branch-picker" })
    setLoadingBranches(true)
    try {
      setBranches(await loadBranches(repoRoot))
    } catch (err) {
      showToast(errorMessage(err), "error", "Loading branches failed")
    } finally {
      setLoadingBranches(false)
    }
  }, [blurInputs, repoRoot, setOverlay, showToast])

  const handleSelectBranch = useCallback(
    async (branch: GitBranchItem) => {
      setOverlay(null)
      if (branch.current) {
        showToast(`Already on ${branch.name}`)
        return
      }
      try {
        await switchBranch(repoRoot, branch.name, branch.remote)
        showToast(`Switched to ${branch.name}`, "success")
      } catch (err) {
        showToast(errorMessage(err), "error", "Switching branch failed")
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
