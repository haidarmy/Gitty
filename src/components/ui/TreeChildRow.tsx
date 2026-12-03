import type { ReactNode } from "react"
import { getFileIcon, getFolderIcon } from "../../icons"
import type { GitFileEntry } from "../../git/types"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import { statusColor } from "../sidebar/colors"

export type TreeChild =
  | { kind: "dir"; name: string; depth: number; collapsed: boolean }
  | { kind: "file"; entry: GitFileEntry; depth: number; displayName: string }
  | { kind: "status"; text: string }

export interface TreeChildRowProps {
  row: TreeChild
  /** Drawn on a primary-colored background: every column uses the panel color. */
  inverted: boolean
  width: number
  nerdIcons: boolean
  theme: Theme
  /** Drawn before the row's own content, such as the graph lanes that run past it. */
  lead?: ReactNode
}

/** A folder, file or status line under an expanded stash or commit. Left part, then (for files) the status. */
export function TreeChildRow({ row, inverted, width, nerdIcons, theme, lead }: TreeChildRowProps) {
  const color = (token: string) => (inverted ? theme.backgroundPanel : token)

  if (row.kind === "dir") {
    const rails = "│ ".repeat(row.depth)
    const glyph = row.collapsed ? "▸ " : "▾ "
    const folderIcon = getFolderIcon(row.collapsed, row.name, nerdIcons)
    const prefixCols = rails.length + glyph.length + (folderIcon.glyph ? 2 : 0)
    return (
      <text selectable={false}>
        {lead}
        <span fg={color(theme.borderSubtle)}>{rails}</span>
        <span fg={color(theme.textMuted)}>{glyph}</span>
        {folderIcon.glyph ? <span fg={color(folderIcon.color)}>{folderIcon.glyph} </span> : null}
        <span fg={color(theme.textMuted)}>{truncateMiddle(row.name, Math.max(6, width - prefixCols))}</span>
      </text>
    )
  }

  if (row.kind === "file") {
    const rails = "│ ".repeat(row.depth)
    const fileIcon = getFileIcon(row.entry.path, nerdIcons)
    const prefixCols = rails.length + (fileIcon.glyph ? 2 : 0)
    return (
      <>
        <text selectable={false}>
          {lead}
          <span fg={color(theme.borderSubtle)}>{rails}</span>
          {fileIcon.glyph ? <span fg={color(fileIcon.color)}>{fileIcon.glyph} </span> : null}
          <span fg={color(theme.text)}>{truncateMiddle(row.displayName, Math.max(6, width - prefixCols - 3))}</span>
        </text>
        <text selectable={false} fg={color(statusColor(row.entry.status, theme))}>
          <b>{row.entry.status}</b>
        </text>
      </>
    )
  }

  return (
    <text selectable={false}>
      {lead}
      <span fg={color(theme.borderSubtle)}>│ </span>
      <span fg={color(theme.textMuted)}>{truncateMiddle(row.text, Math.max(6, width - 2))}</span>
    </text>
  )
}
