import { getFolderIcon } from "../../icons"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import type { SidebarRow } from "../../tree/types"
import { sectionColor } from "./colors"

type SectionRowData = Extract<SidebarRow, { kind: "section" }>
type DirRowData = Extract<SidebarRow, { kind: "dir" }>

export interface SectionRowProps {
  row: SectionRowData
  rowBg: string
  theme: Theme
  onSelectRow: (row: SidebarRow) => void
}

export function SectionRow({ row, rowBg, theme, onSelectRow }: SectionRowProps) {
  const glyph = row.collapsed ? "▸" : "▾"
  const color = sectionColor(row.section, theme)
  return (
    <box
      id={row.id}
      height={1}
      flexShrink={0}
      flexDirection="row"
      justifyContent="space-between"
      paddingLeft={1}
      paddingRight={1}
      backgroundColor={rowBg}
      onMouseDown={() => onSelectRow(row)}
    >
      <text selectable={false} fg={color}>
        <b>
          {glyph} {row.label}
        </b>
      </text>
      <text selectable={false} fg={color}>({row.count})</text>
    </box>
  )
}

export interface DirRowProps {
  row: DirRowData
  rowBg: string
  innerWidth: number
  nerdIcons: boolean
  theme: Theme
  onSelectRow: (row: SidebarRow) => void
}

export function DirRow({ row, rowBg, innerWidth, nerdIcons, theme, onSelectRow }: DirRowProps) {
  const rails = "│ ".repeat(row.depth)
  const glyph = row.collapsed ? "▸" : "▾"
  const folderIcon = getFolderIcon(row.collapsed, row.name, nerdIcons)
  const avail = Math.max(6, innerWidth - row.depth * 2 - (nerdIcons ? 6 : 4))
  return (
    <box
      id={row.id}
      height={1}
      flexShrink={0}
      flexDirection="row"
      paddingLeft={1}
      paddingRight={1}
      backgroundColor={rowBg}
      onMouseDown={() => onSelectRow(row)}
    >
      <text selectable={false}>
        <span fg={theme.borderSubtle}>{rails}</span>
        <span fg={theme.textMuted}>{glyph} </span>
        {folderIcon.glyph ? <span fg={folderIcon.color}>{folderIcon.glyph} </span> : null}
        <span fg={theme.textMuted}>{truncateMiddle(row.name, avail)}</span>
      </text>
    </box>
  )
}
