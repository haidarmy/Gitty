import type { GitFileEntry } from "../../git/types"
import { getFileIcon } from "../../icons"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import type { SidebarRow, SidebarViewMode } from "../../tree/types"
import { statusColor } from "./colors"

type FileRowData = Extract<SidebarRow, { kind: "file" }>

/** Blank columns between the file name and its status glyph. */
const STATUS_GAP = 2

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
  const indicator = selected ? "▎" : " "
  const rails = viewMode === "tree" ? "│ ".repeat(row.depth) : ""
  const fileIcon = getFileIcon(row.entry.path, nerdIcons)
  const prefixCols = 1 + rails.length + (fileIcon.glyph ? 2 : 0)
  const statusCols = 1
  const gapCols = STATUS_GAP
  const maxNameCols = Math.max(6, innerWidth - prefixCols - statusCols - gapCols - 1)
  const display = truncateMiddle(row.displayName, maxNameCols)

  return (
    <box
      id={row.id}
      height={1}
      flexShrink={0}
      flexDirection="row"
      justifyContent="space-between"
      gap={STATUS_GAP}
      paddingRight={1}
      backgroundColor={rowBg}
      onMouseDown={(event) => {
        onSelectRow(row)
        if (event.button === 2) {
          event.stopPropagation()
          onContextMenu?.(row.entry, event.x, event.y)
        }
      }}
    >
      <text>
        <span fg={selected ? theme.primary : theme.backgroundPanel}>{indicator}</span>
        <span fg={theme.borderSubtle}>{rails}</span>
        {fileIcon.glyph ? <span fg={fileIcon.color}>{fileIcon.glyph} </span> : null}
        {active ? <b fg={theme.text}>{display}</b> : <span fg={theme.text}>{display}</span>}
      </text>
      <text
        fg={statusColor(row.entry.status, theme)}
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
        <b>{row.entry.status}</b>
      </text>
    </box>
  )
}
