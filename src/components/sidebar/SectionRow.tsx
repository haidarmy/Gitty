import { getFolderIcon } from "../../icons"
import type { Theme } from "../../theme"
import type { FileSection } from "../../git/types"
import { sectionRowActions, type RowActionId } from "../../tree/rowActions"
import { truncateMiddle } from "../../tree/text"
import type { SidebarRow } from "../../tree/types"
import { RowActions } from "../ui/RowActions"

type SectionRowData = Extract<SidebarRow, { kind: "section" }>
type DirRowData = Extract<SidebarRow, { kind: "dir" }>

export interface SectionRowProps {
  row: SectionRowData
  rowBg: string
  gapAbove: boolean
  theme: Theme
  onSelectRow: (row: SidebarRow) => void
  /** Hovered, or selected in a focused sidebar: show the inline actions. */
  showActions?: boolean
  onAction?: (section: FileSection, id: RowActionId) => void
  onHover?: (rowId: string | undefined) => void
}

export function SectionRow({ row, rowBg, gapAbove, theme, onSelectRow, showActions = false, onAction, onHover }: SectionRowProps) {
  const actions = showActions && onAction ? sectionRowActions(row.section) : []
  return (
    <box
      id={row.id}
      height={1}
      flexShrink={0}
      marginTop={gapAbove ? 1 : 0}
      flexDirection="row"
      justifyContent="space-between"
      paddingRight={2}
      backgroundColor={rowBg}
      onMouseOver={(event) => {
        if (!event.isDragging) onHover?.(row.id)
      }}
      onMouseOut={() => onHover?.(undefined)}
      onMouseDown={() => onSelectRow(row)}
    >
      <box flexDirection="row" minWidth={0} overflow="hidden">
        <text selectable={false} wrapMode="none" flexShrink={0}>
          <span fg={theme.textMuted}>{row.collapsed ? "▸ " : "▾ "}</span>
          <b fg={row.section === "conflicts" ? theme.error : theme.text}>{row.label}</b>
        </text>
        <text selectable={false} wrapMode="none" flexShrink={0} fg={theme.textMuted}>{` ${row.count}`}</text>
      </box>
      <RowActions actions={actions} theme={theme} onAction={(id) => onAction?.(row.section, id)} />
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
  const avail = Math.max(6, innerWidth - row.depth * 2 - (nerdIcons ? 8 : 6))
  return (
    <box
      id={row.id}
      height={1}
      flexShrink={0}
      flexDirection="row"
      paddingLeft={2}
      paddingRight={2}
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
