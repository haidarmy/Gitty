import { basename } from "node:path"
import type { GitFileEntry } from "../../git/types"
import type { Theme } from "../../theme"
import type { ActionMenuItem, DiffChunk } from "../../tree/types"
import { statusColor } from "../sidebar/colors"
import { ActionMenu } from "./ActionMenu"

export type FileContextMenuActionId =
  | "stage"
  | "unstage"
  | "discard"
  | "copy-relative-path"
  | "open-editor"
  | "reveal"
  | "accept-current"
  | "accept-incoming"
export type ChunkContextMenuActionId = "stage" | "unstage" | "discard" | "open-editor" | "reveal"
export type StashFileContextMenuActionId = "apply-file" | "copy-relative-path"

export function getRevealLabel(platform: NodeJS.Platform = process.platform): string {
  if (platform === "darwin") return "Reveal in Finder"
  if (platform === "win32") return "Reveal in Explorer"
  return "Reveal in File Manager"
}

const COPY_PATH = { id: "copy-relative-path", label: "Copy relative path", shortcut: "c", icon: "⧉", group: 1 } as const

export function getStashFileContextMenuItems(): ActionMenuItem<StashFileContextMenuActionId>[] {
  return [
    { id: "apply-file", label: "Apply file changes", shortcut: "a", icon: "⤒", group: 0 },
    COPY_PATH,
  ]
}

function commonFileActions(): ActionMenuItem<ChunkContextMenuActionId>[] {
  return [
    { id: "open-editor", label: "Open in editor", shortcut: "e", icon: "↗", group: 1 },
    { id: "reveal", label: getRevealLabel(), shortcut: "f", icon: "⌕", group: 1 },
  ]
}

/** Git actions, then file actions, then the destructive one last. */
export function getFileContextMenuItems(entry: GitFileEntry): ActionMenuItem<FileContextMenuActionId>[] {
  if (entry.section === "conflicts") {
    return [
      { id: "accept-current", label: "Accept all current", shortcut: "1", group: 0, icon: "⇠" },
      { id: "accept-incoming", label: "Accept all incoming", shortcut: "2", group: 0, icon: "⇢" },
      { id: "stage", label: "Mark resolved", shortcut: "s", group: 0, icon: "✓" },
      COPY_PATH,
      ...commonFileActions(),
      { id: "discard", label: "Reset conflict markers…", shortcut: "x", danger: true, group: 2, icon: "↺" },
    ]
  }
  if (entry.section === "staged") {
    return [
      { id: "unstage", label: "Unstage changes", shortcut: "s", group: 0, icon: "−" },
      COPY_PATH,
      ...commonFileActions(),
    ]
  }
  const untracked = entry.section === "untracked"
  return [
    { id: "stage", label: untracked ? "Stage file" : "Stage changes", shortcut: "s", group: 0, icon: "+" },
    COPY_PATH,
    ...commonFileActions(),
    {
      id: "discard",
      label: untracked ? "Delete file…" : "Discard changes…",
      shortcut: "x",
      danger: true,
      group: 2,
      icon: untracked ? "✕" : "↺",
    },
  ]
}

export function getChunkContextMenuItems(
  entry: GitFileEntry,
): ActionMenuItem<ChunkContextMenuActionId>[] {
  if (entry.section === "staged") {
    return [
      { id: "unstage", label: "Unstage chunk", shortcut: "s", group: 0, icon: "−" },
      ...commonFileActions(),
    ]
  }
  const untracked = entry.section === "untracked"
  return [
    { id: "stage", label: untracked ? "Stage file" : "Stage chunk", shortcut: "s", group: 0, icon: "+" },
    ...commonFileActions(),
    {
      id: "discard",
      label: untracked ? "Delete file…" : "Revert chunk…",
      shortcut: "x",
      danger: true,
      group: 2,
      icon: untracked ? "✕" : "↺",
    },
  ]
}

function FileHint({ entry, theme }: { entry: GitFileEntry; theme: Theme }) {
  const { additions, deletions, binary, status } = entry
  return (
    <text selectable={false} wrapMode="none">
      {!binary && additions > 0 ? <span fg={theme.diffAdded}>{`+${additions} `}</span> : null}
      {!binary && deletions > 0 ? <span fg={theme.diffRemoved}>{`-${deletions} `}</span> : null}
      <b fg={statusColor(status, theme)}>{` ${status}`}</b>
    </text>
  )
}

export interface FileContextMenuProps {
  entry: GitFileEntry
  x: number
  y: number
  selectedIndex: number
  termWidth: number
  termHeight: number
  theme: Theme
  nerdIcons: boolean
  onHoverIndex: (index: number) => void
  onSelectAction: (action: FileContextMenuActionId) => void
  onClose: () => void
}

export function FileContextMenu({ entry, ...rest }: FileContextMenuProps) {
  return (
    <ActionMenu
      title={basename(entry.path)}
      hint={<FileHint entry={entry} theme={rest.theme} />}
      items={getFileContextMenuItems(entry)}
      {...rest}
    />
  )
}

export interface StashFileContextMenuProps {
  entry: GitFileEntry
  x: number
  y: number
  selectedIndex: number
  termWidth: number
  termHeight: number
  theme: Theme
  nerdIcons: boolean
  onHoverIndex: (index: number) => void
  onSelectAction: (action: StashFileContextMenuActionId) => void
  onClose: () => void
}

export function StashFileContextMenu({ entry, ...rest }: StashFileContextMenuProps) {
  return (
    <ActionMenu
      title={basename(entry.path)}
      items={getStashFileContextMenuItems()}
      {...rest}
    />
  )
}

export interface ChunkContextMenuProps {
  entry: GitFileEntry
  chunk: DiffChunk
  totalChunks: number
  x: number
  y: number
  selectedIndex: number
  termWidth: number
  termHeight: number
  theme: Theme
  nerdIcons: boolean
  onHoverIndex: (index: number) => void
  onSelectAction: (action: ChunkContextMenuActionId) => void
  onClose: () => void
}

export function ChunkContextMenu({
  entry,
  chunk,
  totalChunks,
  ...rest
}: ChunkContextMenuProps) {
  const hint = (
    <text selectable={false} wrapMode="none">
      <span fg={rest.theme.diffAdded}>{`+${chunk.additions} `}</span>
      <span fg={rest.theme.diffRemoved}>{`-${chunk.deletions}`}</span>
    </text>
  )
  return (
    <ActionMenu
      title={`Chunk ${chunk.index + 1}/${totalChunks}`}
      hint={hint}
      items={getChunkContextMenuItems(entry)}
      {...rest}
    />
  )
}
