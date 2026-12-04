import { getFolderIcon } from "../../icons"
import type { Theme } from "../../theme"
import type { FileSection } from "../../git/types"
import { sectionRowActions, type RowActionId } from "../../tree/rowActions"
import { truncateMiddle } from "../../tree/text"
import type { SidebarRow } from "../../tree/types"
import { RowActions } from "../ui/RowActions"
import { labelIcon, type NerdUiIcon } from "../../uiIcons"

type SectionRowData = Extract<SidebarRow, { kind: "section" }>
type DirRowData = Extract<SidebarRow, { kind: "dir" }>

const SECTION_ICON_COLOR: Record<FileSection & NerdUiIcon, (theme: Theme) => string> = {
  staged: (theme) => theme.diffAdded,
  changes: (theme) => theme.warning,
  untracked: (theme) => theme.info,
  conflicts: (theme) => theme.error,
}

export interface SectionRowProps {
  row: SectionRowData
  rowBg: string
  gapAbove: boolean
  theme: Theme
  nerdIcons: boolean
  onSelectRow: (row: SidebarRow) => void
  onAction?: (section: FileSection, id: RowActionId) => void
  onHint?: (label: string | undefined) => void
}

export function SectionRow({ row, rowBg, gapAbove, theme, nerdIcons, onSelectRow, onAction, onHint }: SectionRowProps) {
  const actions = onAction ? sectionRowActions(row.section) : []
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
      onMouseDown={() => onSelectRow(row)}
    >
      <box flexDirection="row" minWidth={0} overflow="hidden">
        <text selectable={false} wrapMode="none" flexShrink={0}>
          <span fg={theme.textMuted}>{row.collapsed ? "▸ " : "▾ "}</span>
          <span fg={SECTION_ICON_COLOR[row.section](theme)}>{labelIcon(row.section, nerdIcons)}</span>
          <b fg={row.section === "conflicts" ? theme.error : theme.text}>{row.label}</b>
        </text>
        <text selectable={false} wrapMode="none" flexShrink={0} fg={theme.textMuted}>{` ${row.count}`}</text>
      </box>
      <RowActions actions={actions} theme={theme} nerdIcons={nerdIcons} onHint={onHint} onAction={(id) => onAction?.(row.section, id)} />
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
  const folderIcon = getFolderIcon(nerdIcons)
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
