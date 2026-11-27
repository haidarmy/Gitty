import type { FileSection, GitFileEntry } from "../git/types"

export type SidebarViewMode = "tree" | "list"

export type SidebarRow =
  | {
      kind: "section"
      id: string
      section: FileSection
      label: string
      count: number
      collapsed: boolean
    }
  | {
      kind: "dir"
      id: string
      section: FileSection
      dirPath: string
      name: string
      depth: number
      collapsed: boolean
    }
  | {
      kind: "file"
      id: string
      entry: GitFileEntry
      depth: number
      displayName: string
      dirLabel: string
    }

export interface DiffChunk {
  index: number
  scrollRow: number
  startRow: number
  endRow: number
  oldStart: number
  oldCount: number
  newStart: number
  newCount: number
  additions: number
  deletions: number
  patch: string
}
