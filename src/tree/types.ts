import type { FileSection, GitFileEntry, GitStashItem } from "../git/types"

export type SidebarViewMode = "tree" | "list"

export type SidebarRow =
  | {
      kind: "section"
      id: string
      section: FileSection
      label: string
      /** Commit, branch or stash the files belong to, shown after the label. */
      context?: string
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

export type FileTreeNode =
  | {
      kind: "dir"
      dirPath: string
      name: string
      depth: number
      collapsed: boolean
      parentDirPath?: string
    }
  | {
      kind: "file"
      entry: GitFileEntry
      depth: number
      displayName: string
      dirLabel: string
      parentDirPath?: string
    }

export type StashPickerRow =
  | {
      kind: "stash"
      id: string
      stash: GitStashItem
      expanded: boolean
      loading: boolean
      fileCount?: number
    }
  | {
      kind: "dir"
      id: string
      stash: GitStashItem
      dirPath: string
      name: string
      depth: number
      collapsed: boolean
      parentId: string
    }
  | {
      kind: "file"
      id: string
      stash: GitStashItem
      entry: GitFileEntry
      depth: number
      displayName: string
      dirLabel: string
      parentId: string
    }
  | {
      kind: "status"
      id: string
      stash: GitStashItem
      text: string
      parentId: string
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
