import { useCallback } from "react"
import { loadStashFiles, stashSource } from "../git/stash"
import type { GitFileEntry, GitStashItem } from "../git/types"
import type { ShowToast } from "./types"
import { useExpandedFiles } from "./useExpandedFiles"

export interface StashTreeApi {
  expandedStashes: Set<string>
  stashFilesByOid: Record<string, GitFileEntry[]>
  loadingStashOids: Set<string>
  collapsedStashDirs: Set<string>
  /** Forgets everything, for another repository. */
  reset: () => void
  /** Drops state of stashes that no longer exist. */
  prune: (loaded: readonly GitStashItem[]) => void
  toggleStashExpanded: (stash: GitStashItem) => Promise<void>
  toggleStashDir: (oid: string, dirPath: string) => void
}

/** Which stashes are expanded into their changed-file tree, and what is loaded for them. */
export function useStashTree(repoRoot: string, showToast: ShowToast): StashTreeApi {
  const tree = useExpandedFiles(showToast)
  const { reset, toggleExpanded, toggleDir, prune: pruneKeys } = tree

  const prune = useCallback(
    (loaded: readonly GitStashItem[]) => pruneKeys(new Set(loaded.map((stash) => stash.oid))),
    [pruneKeys],
  )
  const toggleStashExpanded = useCallback(
    (stash: GitStashItem) => toggleExpanded(stash.oid, () => loadStashFiles(repoRoot, stashSource(stash))),
    [repoRoot, toggleExpanded],
  )

  return {
    expandedStashes: tree.expanded,
    stashFilesByOid: tree.filesByKey,
    loadingStashOids: tree.loading,
    collapsedStashDirs: tree.collapsedDirs,
    reset,
    prune,
    toggleStashExpanded,
    toggleStashDir: toggleDir,
  }
}
