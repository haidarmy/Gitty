import { basename } from "node:path"
import type { GitFileEntry } from "../../git/types"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import type { DiffChunk } from "../../tree/types"
import { PickerModal } from "./PickerModal"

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
export interface ContextMenuItem<T extends string = FileContextMenuActionId> {
  id: T
  label: string
  shortcut: string
  danger: boolean
}

export function getRevealLabel(platform: NodeJS.Platform = process.platform): string {
  if (platform === "darwin") return "Reveal in Finder"
  if (platform === "win32") return "Reveal in Explorer"
  return "Reveal in File Manager"
}

export function getStashFileContextMenuItems(): ContextMenuItem<StashFileContextMenuActionId>[] {
  return [
    { id: "apply-file", label: "Apply File Changes", shortcut: "a", danger: false },
    { id: "copy-relative-path", label: "Copy Relative Path", shortcut: "c", danger: false },
  ]
}


function commonFileActions(): ContextMenuItem<ChunkContextMenuActionId>[] {
  return [
    { id: "open-editor", label: "Open in Editor", shortcut: "e", danger: false },
    { id: "reveal", label: getRevealLabel(), shortcut: "f", danger: false },
  ]
}

export function getFileContextMenuItems(entry: GitFileEntry): ContextMenuItem[] {
  if (entry.section === "conflicts") {
    return [
      { id: "accept-current", label: "Accept All Current", shortcut: "1", danger: false },
      { id: "accept-incoming", label: "Accept All Incoming", shortcut: "2", danger: false },
      { id: "stage", label: "Mark Resolved (Stage)", shortcut: "s", danger: false },
      { id: "discard", label: "Reset Conflict Markers...", shortcut: "x", danger: true },
      { id: "copy-relative-path", label: "Copy Relative Path", shortcut: "c", danger: false },
      ...commonFileActions(),
    ]
  }
  if (entry.section === "staged") {
    return [
      { id: "unstage", label: "Unstage Changes", shortcut: "s", danger: false },
      { id: "copy-relative-path", label: "Copy Relative Path", shortcut: "c", danger: false },
      ...commonFileActions(),
    ]
  }
  return [
    {
      id: "stage",
      label: entry.section === "untracked" ? "Stage File" : "Stage Changes",
      shortcut: "s",
      danger: false,
    },
    {
      id: "discard",
      label: entry.section === "untracked" ? "Delete File..." : "Discard Changes...",
      shortcut: "x",
      danger: true,
    },
    { id: "copy-relative-path", label: "Copy Relative Path", shortcut: "c", danger: false },
    ...commonFileActions(),
  ]
}

export function getChunkContextMenuItems(
  entry: GitFileEntry,
): ContextMenuItem<ChunkContextMenuActionId>[] {
  if (entry.section === "staged") {
    return [
      { id: "unstage", label: "Unstage Chunk", shortcut: "s", danger: false },
      ...commonFileActions(),
    ]
  }
  return [
    {
      id: "stage",
      label: entry.section === "untracked" ? "Stage File" : "Stage Chunk",
      shortcut: "s",
      danger: false,
    },
    {
      id: "discard",
      label: entry.section === "untracked" ? "Delete File..." : "Revert Chunk...",
      shortcut: "x",
      danger: true,
    },
    ...commonFileActions(),
  ]
}

interface ContextMenuBoxProps<T extends string> {
  title: string
  items: readonly ContextMenuItem<T>[]
  x: number
  y: number
  selectedIndex: number
  termWidth: number
  termHeight: number
  theme: Theme
  onHoverIndex: (index: number) => void
  onSelectAction: (action: T) => void
  onClose: () => void
}

function ContextMenuBox<T extends string>({
  title,
  items,
  x,
  y,
  selectedIndex,
  termWidth,
  termHeight,
  theme,
  onHoverIndex,
  onSelectAction,
  onClose,
}: ContextMenuBoxProps<T>) {
  return (
    <PickerModal
      title={<span fg={theme.textMuted}>{truncateMiddle(title, 32)}</span>}
      theme={theme}
      termWidth={termWidth}
      termHeight={termHeight}
      minWidth={26}
      maxWidth={36}
      paddingX={1}
      anchor={{ x, y }}
      backdrop={true}
      groups={[{ items }]}
      idOf={(item) => item.id}
      rowIdPrefix="ctx:"
      selectedIndex={selectedIndex}
      onHoverIndex={onHoverIndex}
      onSelect={(item) => onSelectAction(item.id)}
      onClose={onClose}
      emptyText="No actions"
      selectedBg="active"
      renderRow={(item, selected) => (
        <>
          <text
            selectable={false}
            fg={item.danger ? theme.error : selected ? theme.primary : theme.text}
          >
            {selected ? `▸ ${item.label}` : `  ${item.label}`}
          </text>
          <text selectable={false} fg={theme.textMuted}>[{item.shortcut}]</text>
        </>
      )}
    />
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
  onHoverIndex: (index: number) => void
  onSelectAction: (action: FileContextMenuActionId) => void
  onClose: () => void
}

export function FileContextMenu({ entry, ...rest }: FileContextMenuProps) {
  return (
    <ContextMenuBox
      title={basename(entry.path)}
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
  onHoverIndex: (index: number) => void
  onSelectAction: (action: StashFileContextMenuActionId) => void
  onClose: () => void
}

export function StashFileContextMenu({ entry, ...rest }: StashFileContextMenuProps) {
  return (
    <ContextMenuBox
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
  const title = `Chunk ${chunk.index + 1}/${totalChunks} (+${chunk.additions} -${chunk.deletions})`
  return <ContextMenuBox title={title} items={getChunkContextMenuItems(entry)} {...rest} />
}
