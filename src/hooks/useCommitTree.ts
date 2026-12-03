import { useCallback, useMemo } from "react"
import { commitSource, isCommitView } from "../git/history"
import { loadRefFiles } from "../git/status"
import type { DiffSource, GitCommitGraphItem, GitFileEntry } from "../git/types"
import { buildGraphRows } from "../tree/commitGraph"
import type { GraphRow } from "../tree/types"
import type { ShowToast } from "./types"
import { useExpandedFiles } from "./useExpandedFiles"

export interface UseCommitTreeOptions {
  repoRoot: string
  commits: readonly GitCommitGraphItem[]
  source: DiffSource
  setSource: (source: DiffSource) => void
  setNextPreferredId: (id: string | undefined) => void
  showToast: ShowToast
}

export interface CommitTreeApi {
  /** Rows of the sidebar graph: commits with the files of the expanded ones. */
  rows: GraphRow[]
  /** Forgets everything, for another repository. */
  reset: () => void
  /** Views the commit and lists its files; a second press on the commit being viewed folds them again. */
  activateCommit: (commit: GitCommitGraphItem) => void
  toggleCommitExpanded: (commit: GitCommitGraphItem) => Promise<void>
  toggleCommitDir: (sha: string, dirPath: string) => void
  openCommitFile: (commit: GitCommitGraphItem, entry: GitFileEntry) => void
}

/** The commits of the sidebar graph that are expanded into their changed-file tree. */
export function useCommitTree({ repoRoot, commits, source, setSource, setNextPreferredId, showToast }: UseCommitTreeOptions): CommitTreeApi {
  const tree = useExpandedFiles(showToast)
  const { expand, toggleExpanded, toggleDir, reset } = tree

  const rows = useMemo(
    () =>
      buildGraphRows(commits, {
        expanded: tree.expanded,
        filesBySha: tree.filesByKey,
        loading: tree.loading,
        collapsedDirs: tree.collapsedDirs,
      }),
    [commits, tree.expanded, tree.filesByKey, tree.loading, tree.collapsedDirs],
  )

  const loadFiles = useCallback(
    (commit: GitCommitGraphItem) => () => loadRefFiles(repoRoot, commitSource(commit)),
    [repoRoot],
  )
  const toggleCommitExpanded = useCallback(
    (commit: GitCommitGraphItem) => toggleExpanded(commit.sha, loadFiles(commit)),
    [loadFiles, toggleExpanded],
  )

  const activateCommit = useCallback(
    (commit: GitCommitGraphItem) => {
      if (tree.expanded.has(commit.sha) && isCommitView(source) && source.ref === commit.sha) {
        void toggleCommitExpanded(commit)
        return
      }
      void expand(commit.sha, loadFiles(commit))
      setSource(commitSource(commit))
    },
    [expand, loadFiles, setSource, source, toggleCommitExpanded, tree.expanded],
  )

  const openCommitFile = useCallback(
    (commit: GitCommitGraphItem, entry: GitFileEntry) => {
      setNextPreferredId(entry.id)
      setSource(commitSource(commit))
    },
    [setNextPreferredId, setSource],
  )

  return { rows, reset, activateCommit, toggleCommitExpanded, toggleCommitDir: toggleDir, openCommitFile }
}
