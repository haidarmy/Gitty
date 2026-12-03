import type { ImageInfo } from "@opentui/core"

export class NotAGitRepoError extends Error {
  constructor(cwd: string) {
    super(`${cwd} is not inside a git repository.`)
    this.name = "NotAGitRepoError"
  }
}

export type FileSection = "conflicts" | "staged" | "changes" | "untracked"
export type FileStatus = "M" | "A" | "D" | "R" | "C" | "U" | "?"

export type DiffSource =
  | { mode: "working" }
  | { mode: "ref"; ref: string; range: string; label: string; kind: "branch" | "commit" }
  | { mode: "stash"; ref: string; oid: string; label: string }

export interface GitFileEntry {
  id: string
  path: string
  oldPath?: string
  section: FileSection
  status: FileStatus
  conflictCode?: string
  additions: number
  deletions: number
  binary: boolean
}

export interface MergeState {
  kind: "merge" | "rebase" | "cherry-pick" | "revert"
  incomingLabel: string
}

export interface RepoContext {
  root: string
  branch: string
  headSha: string
  isDetached: boolean
  hasCommits: boolean
  mergeState?: MergeState
}

export interface WorkspaceRepo {
  repo: RepoContext
  label: string
  kind: "root" | "submodule"
  changedCount: number
}

export interface GitRefItem {
  ref: string
  range: string
  label: string
  kind: "branch" | "commit"
  detail: string
}

export interface GitBranchItem {
  /** Short name: `main` for a local branch, `origin/main` for a remote one. */
  name: string
  remote: boolean
  current: boolean
  detail: string
}

export interface GitCommitGraphItem {
  sha: string
  parents: string[]
  subject: string
  author: string
  relativeDate: string
  decorations: string[]
  /** This commit's row of the graph (see `layoutGraph`). */
  graph: string
  /** Lane color slot for each character of `graph`. */
  graphColors: number[]
}

export interface GitStashItem {
  index: number
  ref: string
  oid: string
  message: string
  relTime: string
}

export interface BinaryImageSide {
  bytes?: Uint8Array
  byteSize: number
  tooLarge: boolean
  info?: Pick<ImageInfo, "width" | "height" | "format" | "hasAlpha">
  error?: string
}

export interface BinaryImageDiff {
  before?: BinaryImageSide
  after?: BinaryImageSide
}

export interface PatchResult {
  patch: string
  binary: boolean
  truncated: boolean
  empty: boolean
  totalLines: number
  imageDiff?: BinaryImageDiff
}
