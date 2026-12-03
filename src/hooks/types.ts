import type { GitCommitGraphItem, GitFileEntry, GitStashItem } from "../git/types"
import type { DiffChunk } from "../tree/types"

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
  | { kind: "commit-graph-confirm"; commit: GitCommitGraphItem; action: "checkout" | "cherry-pick" }
  | { kind: "help" }
  | { kind: "settings"; query: string; selectedIndex: number }
  | { kind: "ref-picker" }
  | { kind: "repo-picker" }
  | { kind: "branch-picker" }
  | { kind: "theme-picker"; previousTheme: string }
  | { kind: "stash-picker" }
  | { kind: "stash-menu"; stash: GitStashItem; x: number; y: number; selectedIndex: number }
  | { kind: "stash-rename"; stash: GitStashItem }
  | { kind: "stash-drop"; stash: GitStashItem }
  | { kind: "discard"; entry: GitFileEntry; chunk?: DiffChunk }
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

export type ShowToast = (text: string, kind?: "info" | "error") => void

export type SetOverlay = (value: OverlayState | ((prev: OverlayState) => OverlayState)) => void
