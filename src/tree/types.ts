import type { FileSection, GitCommitGraphItem, GitFileEntry, GitStashItem } from "../git/types"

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

/** A row of the sidebar commit graph: a commit, or one of the changed-file rows under an expanded commit. */
export type GraphRow =
  | { kind: "commit"; id: string; commit: GitCommitGraphItem; expanded: boolean; loading: boolean }
  | {
      kind: "dir"
      id: string
      commit: GitCommitGraphItem
      dirPath: string
      name: string
      depth: number
      collapsed: boolean
      parentId: string
    }
  | {
      kind: "file"
      id: string
      commit: GitCommitGraphItem
      entry: GitFileEntry
      depth: number
      displayName: string
      parentId: string
    }
  | { kind: "status"; id: string; commit: GitCommitGraphItem; text: string; parentId: string }

/** One row of a right-click menu (see `ActionMenu`). */
export interface ActionMenuItem<T extends string> {
  id: T
  label: string
  /** Key that runs the action while the menu is open. */
  shortcut: string
  /** One-column glyph in front of the label. */
  icon: string
  danger?: boolean
  /** Items with the same group sit together; a thin rule separates groups. */
  group: number
}
