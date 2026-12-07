import type { GitCommitGraphItem, GitFileEntry, GitStashItem } from "../git/types"
import type { DiffChunk } from "../tree/types"
import type { ToastVariant } from "../tree/toast"

/** Highlighted button of a yes/no dialog; Confirm until the arrows move it. */
export type DialogChoice = "confirm" | "cancel"

export type OverlayState =
  | null
  | { kind: "commit-graph" }
  | {
      kind: "commit-graph-menu"
      commit: GitCommitGraphItem
      x: number
      y: number
      selectedIndex: number
    }
  | { kind: "commit-graph-confirm"; commit: GitCommitGraphItem; action: "checkout" | "cherry-pick"; choice?: DialogChoice }
  | { kind: "help" }
  | { kind: "settings"; query: string; selectedIndex: number }
  | { kind: "ref-picker" }
  | { kind: "repo-picker" }
  | { kind: "branch-picker" }
  | { kind: "theme-picker"; previousTheme: string }
  | { kind: "stash-picker" }
  | { kind: "stash-menu"; stash: GitStashItem; x: number; y: number; selectedIndex: number }
  | { kind: "stash-rename"; stash: GitStashItem }
  | { kind: "stash-drop"; stash: GitStashItem; choice?: DialogChoice }
  | { kind: "discard"; entry: GitFileEntry; entries?: readonly GitFileEntry[]; chunk?: DiffChunk; choice?: DialogChoice }
  | { kind: "context-menu"; entry: GitFileEntry; x: number; y: number; selectedIndex: number }
  | {
      kind: "stash-file-context-menu"
      entry: GitFileEntry
      x: number
      y: number
      selectedIndex: number
    }
  | {
      kind: "chunk-menu"
      entry: GitFileEntry
      chunk: DiffChunk
      x: number
      y: number
      selectedIndex: number
    }

/** Show a toast; `info` by default. Errors pass a `title` naming what failed. */
export type ShowToast = (message: string, variant?: ToastVariant, title?: string) => void

export type SetOverlay = (value: OverlayState | ((prev: OverlayState) => OverlayState)) => void
