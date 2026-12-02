import { useState } from "react"
import { getFolderIcon } from "../../icons"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import type { SidebarRow } from "../../tree/types"

type SectionRowData = Extract<SidebarRow, { kind: "section" }>
type DirRowData = Extract<SidebarRow, { kind: "dir" }>

export interface SectionRowProps {
  row: SectionRowData
  rowBg: string
  gapAbove: boolean
  theme: Theme
  onSelectRow: (row: SidebarRow) => void
  /** Only given while the list shows a commit, comparison or stash. */
  onExit?: () => void
  onHoverExit?: (hovering: boolean) => void
}

export function SectionRow({ row, rowBg, gapAbove, theme, onSelectRow, onExit, onHoverExit }: SectionRowProps) {
  const [hoverExit, setHoverExit] = useState(false)
  const hover = (on: boolean) => {
    setHoverExit(on)
    onHoverExit?.(on)
  }
  return (
    <box
      id={row.id}
      height={1}
      flexShrink={0}
      marginTop={gapAbove ? 1 : 0}
      flexDirection="row"
      paddingRight={2}
      justifyContent="space-between"
      backgroundColor={rowBg}
      onMouseDown={() => onSelectRow(row)}
    >
      <text selectable={false} wrapMode="none">
        <span fg={theme.textMuted}>{row.collapsed ? "▸ " : "▾ "}</span>
        <b fg={row.section === "conflicts" ? theme.error : theme.text}>{row.label}</b>
        {row.context ? <b fg={theme.primary}>{` ${row.context}`}</b> : null}
        <span fg={theme.textMuted}>{` ${row.count}`}</span>
      </text>
      {onExit ? (
        <text
          selectable={false}
          wrapMode="none"
          flexShrink={0}
          fg={hoverExit ? theme.text : theme.textMuted}
          onMouseOver={(event) => {
            if (!event.isDragging) hover(true)
          }}
          onMouseOut={() => hover(false)}
          onMouseDown={(event) => {
            event.stopPropagation()
            hover(false)
            onExit()
          }}
        >
          ↩
        </text>
      ) : null}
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
