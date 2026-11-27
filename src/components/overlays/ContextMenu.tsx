import { basename } from "node:path"
import type { GitFileEntry } from "../../git/types"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import type { DiffChunk } from "../../tree/types"

export type FileContextMenuActionId = "stage" | "unstage" | "discard"

export interface ContextMenuItem<T extends string = FileContextMenuActionId> {
  id: T
  label: string
  shortcut: string
  danger: boolean
}

export function getFileContextMenuItems(entry: GitFileEntry): ContextMenuItem[] {
  if (entry.section === "staged") {
    return [{ id: "unstage", label: "Unstage Changes", shortcut: "s", danger: false }]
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
  ]
}

export function getChunkContextMenuItems(entry: GitFileEntry): ContextMenuItem[] {
  if (entry.section === "staged") {
    return [{ id: "unstage", label: "Unstage Chunk", shortcut: "s", danger: false }]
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
  ]
}

interface ContextMenuBoxProps {
  title: string
  items: readonly ContextMenuItem[]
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

function ContextMenuBox({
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
}: ContextMenuBoxProps) {
  const menuWidth = Math.min(36, Math.max(26, termWidth - 2))
  const menuHeight = items.length + 4
  const left = Math.max(0, Math.min(x, termWidth - menuWidth))
  const top = Math.max(0, Math.min(y, termHeight - menuHeight))
  const clippedTitle = truncateMiddle(title, menuWidth - 4)

  return (
    <>
      <box
        position="absolute"
        left={0}
        top={0}
        width={termWidth}
        height={termHeight}
        zIndex={19}
        onMouseDown={onClose}
      />
      <box
        position="absolute"
        left={left}
        top={top}
        width={menuWidth}
        height={menuHeight}
        zIndex={20}
        border={true}
        borderStyle="rounded"
        borderColor={theme.borderSubtle}
        backgroundColor={theme.backgroundPanel}
        flexDirection="column"
      >
        <box
          height={1}
          flexShrink={0}
          paddingLeft={1}
          paddingRight={1}
          backgroundColor={theme.backgroundElement}
        >
          <text fg={theme.textMuted}>
            <b>{clippedTitle}</b>
          </text>
        </box>
        <box height={1} flexShrink={0} backgroundColor={theme.backgroundPanel} />
        <box flexDirection="column" gap={0}>
          {items.map((item, idx) => {
            const selected = idx === selectedIndex
            const fg = item.danger ? theme.error : selected ? theme.primary : theme.text
            return (
              <box
                key={item.id}
                height={1}
                flexShrink={0}
                paddingLeft={1}
                paddingRight={1}
                flexDirection="row"
                justifyContent="space-between"
                backgroundColor={selected ? theme.backgroundActive : theme.backgroundPanel}
                onMouseOver={() => {
                  if (selectedIndex !== idx) onHoverIndex(idx)
                }}
                onMouseMove={() => {
                  if (selectedIndex !== idx) onHoverIndex(idx)
                }}
                onMouseDown={(event) => {
                  event.stopPropagation()
                  onSelectAction(item.id)
                }}
              >
                <text fg={fg}>{selected ? `▸ ${item.label}` : `  ${item.label}`}</text>
                <text fg={theme.textMuted}>[{item.shortcut}]</text>
              </box>
            )
          })}
        </box>
      </box>
    </>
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
  onSelectAction: (action: FileContextMenuActionId) => void
  onClose: () => void
}

export function ChunkContextMenu({
  entry,
  chunk,
  totalChunks,
  ...rest
}: ChunkContextMenuProps) {
  const title = `Chunk ${chunk.index + 1}/${totalChunks} (+${chunk.additions} -${chunk.deletions})`
  return (
    <ContextMenuBox
      title={title}
      items={getChunkContextMenuItems(entry)}
      {...rest}
    />
  )
}
