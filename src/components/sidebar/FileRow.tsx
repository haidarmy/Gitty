import type { GitFileEntry } from "../../git/types"
import { getFileIcon } from "../../icons"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import type { SidebarRow, SidebarViewMode } from "../../tree/types"
import { ACCENT_BAR } from "../ui/accentBar"
import { statusColor } from "./colors"

/** Narrower sidebars keep the room for the file name. */
const COUNTS_MIN_WIDTH = 30

type FileRowData = Extract<SidebarRow, { kind: "file" }>

export interface FileRowProps {
  row: FileRowData
  rowBg: string
  innerWidth: number
  selected: boolean
  active: boolean
  viewMode: SidebarViewMode
  nerdIcons: boolean
  theme: Theme
  onSelectRow: (row: SidebarRow) => void
  onToggleStage: (entry: GitFileEntry) => void
  onContextMenu?: (entry: GitFileEntry, x: number, y: number) => void
}

export function FileRow({
  row,
  rowBg,
  innerWidth,
  selected,
  active,
  viewMode,
  nerdIcons,
  theme,
  onSelectRow,
  onToggleStage,
  onContextMenu,
}: FileRowProps) {
  const indicator = selected ? ACCENT_BAR : " "
  const rails = viewMode === "tree" ? "│ ".repeat(row.depth) : ""
  const fileIcon = getFileIcon(row.entry.path, nerdIcons)
  const prefixCols = 2 + rails.length + (fileIcon.glyph ? 2 : 0)
  const { additions, deletions, binary, status } = row.entry
  const counts = [additions > 0 ? `+${additions}` : "", deletions > 0 ? `-${deletions}` : ""].filter(Boolean).join(" ")
  const countText = !binary && innerWidth >= COUNTS_MIN_WIDTH ? counts : ""
  // Status letter, the gaps around it and the right padding.
  const tailCols = 4 + (countText ? countText.length + 1 : 0)
  const maxNameCols = Math.max(6, innerWidth - prefixCols - tailCols)
  const display = truncateMiddle(row.displayName, maxNameCols)

  return (
    <box
      id={row.id}
      height={1}
      flexShrink={0}
      flexDirection="row"
      justifyContent="space-between"
      gap={1}
      paddingRight={2}
      backgroundColor={rowBg}
      onMouseDown={(event) => {
        onSelectRow(row)
        if (event.button === 2) {
          event.stopPropagation()
          onContextMenu?.(row.entry, event.x, event.y)
        }
      }}
    >
      <text selectable={false} wrapMode="none">
        <span fg={theme.primary}>{indicator} </span>
        <span fg={theme.borderSubtle}>{rails}</span>
        {fileIcon.glyph ? <span fg={fileIcon.color}>{fileIcon.glyph} </span> : null}
        {active ? <b fg={theme.text}>{display}</b> : <span fg={theme.text}>{display}</span>}
      </text>
      <box flexDirection="row" flexShrink={0} gap={1}>
      {countText ? <text selectable={false} fg={theme.textMuted}>{countText}</text> : null}
      <text
        selectable={false}
        fg={statusColor(status, theme)}
        onMouseDown={(event) => {
          event.stopPropagation()
          if (event.button === 2) {
            onSelectRow(row)
            onContextMenu?.(row.entry, event.x, event.y)
          } else {
            onToggleStage(row.entry)
          }
        }}
      >
        <b>{status}</b>
      </text>
      </box>
    </box>
  )
}
