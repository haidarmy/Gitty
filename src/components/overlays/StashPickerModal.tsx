import type { GitFileEntry, GitStashItem } from "../../git/types"
import { getFileIcon, getFolderIcon } from "../../icons"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import type { StashPickerRow } from "../../tree/types"
import { statusColor } from "../sidebar/colors"
import { PickerModal } from "./PickerModal"

export interface StashPickerModalProps {
  rows: readonly StashPickerRow[]
  selectedIndex: number
  query: string
  loading: boolean
  nerdIcons: boolean
  termWidth: number
  termHeight: number
  theme: Theme
  onQueryChange: (q: string) => void
  onSelectStash: (stash: GitStashItem) => void
  onToggleStash: (stash: GitStashItem) => void
  onToggleDir: (oid: string, dirPath: string) => void
  onOpenFile: (stash: GitStashItem, entry: GitFileEntry) => void
  onHoverIndex: (index: number) => void
  onClose: () => void
}

export function StashPickerModal({
  rows,
  selectedIndex,
  query,
  loading,
  nerdIcons,
  termWidth,
  termHeight,
  theme,
  onQueryChange,
  onSelectStash,
  onToggleStash,
  onToggleDir,
  onOpenFile,
  onHoverIndex,
  onClose,
}: StashPickerModalProps) {
  return (
    <PickerModal
      title="Stashes"
      hint="[←/→] Tree  [Enter] Select  [Esc] Close"
      theme={theme}
      termWidth={termWidth}
      termHeight={termHeight}
      minWidth={52}
      maxWidth={84}
      maxHeight={Math.min(24, Math.max(12, termHeight - 4))}
      search={{
        value: query,
        placeholder: "filter stashes...",
        onChange: onQueryChange,
      }}
      groups={[{ items: rows }]}
      idOf={(row) => row.id}
      rowIdPrefix=""
      selectedIndex={selectedIndex}
      onHoverIndex={onHoverIndex}
      onSelect={(row) => {
        const idx = rows.findIndex((r) => r.id === row.id)
        if (idx >= 0) onHoverIndex(idx)
        if (row.kind === "stash") onSelectStash(row.stash)
        else if (row.kind === "dir") onToggleDir(row.stash.oid, row.dirPath)
        else if (row.kind === "file") onOpenFile(row.stash, row.entry)
      }}
      onClose={onClose}
      emptyText={loading ? "Loading stashes…" : "No stashes"}
      renderRow={(row, selected, width) => {
        if (row.kind === "stash") {
          const refTag = `[${row.stash.ref}]`
          const timeWidth = Math.min(18, Math.max(8, row.stash.relTime.length))
          const msgWidth = Math.max(12, width - 2 - refTag.length - timeWidth - 2)
          return (
            <>
              <box flexDirection="row">
                <text
                  selectable={false}
                  fg={selected ? theme.backgroundPanel : theme.textMuted}
                  onMouseDown={(event) => {
                    event.stopPropagation()
                    onToggleStash(row.stash)
                  }}
                >
                  {row.expanded ? "▾ " : "▸ "}
                </text>
                <text selectable={false}>
                  <span fg={selected ? theme.backgroundPanel : theme.textMuted}>
                    {`${refTag} `}
                  </span>
                  <span fg={selected ? theme.backgroundPanel : theme.text}>
                    {truncateMiddle(row.stash.message, msgWidth)}
                  </span>
                </text>
              </box>
              <text selectable={false} fg={selected ? theme.backgroundPanel : theme.textMuted}>
                {truncateMiddle(row.stash.relTime, timeWidth).padStart(timeWidth)}
              </text>
            </>
          )
        }

        if (row.kind === "dir") {
          const rails = "│ ".repeat(row.depth)
          const glyph = row.collapsed ? "▸ " : "▾ "
          const folderIcon = getFolderIcon(row.collapsed, row.name, nerdIcons)
          const prefixCols = rails.length + glyph.length + (folderIcon.glyph ? 2 : 0)
          const maxNameCols = Math.max(8, width - prefixCols)
          return (
            <text selectable={false}>
              <span fg={selected ? theme.backgroundPanel : theme.borderSubtle}>{rails}</span>
              <span fg={selected ? theme.backgroundPanel : theme.textMuted}>{glyph}</span>
              {folderIcon.glyph ? (
                <span fg={selected ? theme.backgroundPanel : folderIcon.color}>
                  {folderIcon.glyph}{" "}
                </span>
              ) : null}
              <span fg={selected ? theme.backgroundPanel : theme.textMuted}>
                {truncateMiddle(row.name, maxNameCols)}
              </span>
            </text>
          )
        }

        if (row.kind === "file") {
          const rails = "│ ".repeat(row.depth)
          const fileIcon = getFileIcon(row.entry.path, nerdIcons)
          const prefixCols = rails.length + (fileIcon.glyph ? 2 : 0)
          const maxNameCols = Math.max(8, width - prefixCols - 3)
          return (
            <>
              <text selectable={false}>
                <span fg={selected ? theme.backgroundPanel : theme.borderSubtle}>{rails}</span>
                {fileIcon.glyph ? (
                  <span fg={selected ? theme.backgroundPanel : fileIcon.color}>
                    {fileIcon.glyph}{" "}
                  </span>
                ) : null}
                <span fg={selected ? theme.backgroundPanel : theme.text}>
                  {truncateMiddle(row.displayName, maxNameCols)}
                </span>
              </text>
              <text
                selectable={false}
                fg={selected ? theme.backgroundPanel : statusColor(row.entry.status, theme)}
              >
                <b>{row.entry.status}</b>
              </text>
            </>
          )
        }

        return (
          <text selectable={false}>
            <span fg={selected ? theme.backgroundPanel : theme.borderSubtle}>│ </span>
            <span fg={selected ? theme.backgroundPanel : theme.textMuted}>
              {truncateMiddle(row.text, Math.max(8, width - 2))}
            </span>
          </text>
        )
      }}
    />
  )
}
