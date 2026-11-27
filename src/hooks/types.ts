import type { GitFileEntry } from "../git/types"
import type { DiffChunk } from "../tree/types"

export type OverlayState =
  | null
  | { kind: "help" }
  | { kind: "ref-picker" }
  | { kind: "repo-picker" }
  | { kind: "theme-picker"; previousTheme: string }
  | { kind: "discard"; entry: GitFileEntry; chunk?: DiffChunk }
  | { kind: "context-menu"; entry: GitFileEntry; x: number; y: number; selectedIndex: number }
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
