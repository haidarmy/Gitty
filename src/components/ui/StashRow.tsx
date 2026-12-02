import { getFileIcon, getFolderIcon } from "../../icons"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import type { StashPickerRow } from "../../tree/types"
import { statusColor } from "../sidebar/colors"

export interface StashRowProps {
  row: StashPickerRow
  /** Drawn on a primary-colored background: every column uses the panel color. */
  inverted: boolean
  width: number
  nerdIcons: boolean
  theme: Theme
  onToggleStash: (row: Extract<StashPickerRow, { kind: "stash" }>) => void
}

/** Content of one stash-tree row, shared by the sidebar section and the modal. Left part, then right part. */
export function StashRow({ row, inverted, width, nerdIcons, theme, onToggleStash }: StashRowProps) {
  const color = (token: string) => (inverted ? theme.backgroundPanel : token)

  if (row.kind === "stash") {
    const refTag = `[${row.stash.ref}]`
    // A narrow sidebar keeps the message and leaves out the age.
    const timeWidth = width >= 46 ? Math.min(18, Math.max(8, row.stash.relTime.length)) : 0
    const msgWidth = Math.max(6, width - 3 - refTag.length - (timeWidth ? timeWidth + 2 : 0))
    // Git's "On main: " prefix costs a narrow sidebar most of its room.
    const message = width < 46 ? row.stash.message.replace(/^(?:WIP on|On) [^:]+: /, "") : row.stash.message
    return (
      <>
        <box flexDirection="row">
          <text
            selectable={false}
            fg={color(theme.textMuted)}
            onMouseDown={(event) => {
              event.stopPropagation()
              onToggleStash(row)
            }}
          >
            {row.expanded ? "▾ " : "▸ "}
          </text>
          <text selectable={false} wrapMode="none">
            <span fg={color(theme.textMuted)}>{`${refTag} `}</span>
            <span fg={color(theme.text)}>{truncateMiddle(message, msgWidth)}</span>
          </text>
        </box>
        {timeWidth ? (
          <text selectable={false} fg={color(theme.textMuted)}>
            {truncateMiddle(row.stash.relTime, timeWidth).padStart(timeWidth)}
          </text>
        ) : null}
      </>
    )
  }

  if (row.kind === "dir") {
    const rails = "│ ".repeat(row.depth)
    const glyph = row.collapsed ? "▸ " : "▾ "
    const folderIcon = getFolderIcon(row.collapsed, row.name, nerdIcons)
    const prefixCols = rails.length + glyph.length + (folderIcon.glyph ? 2 : 0)
    return (
      <text selectable={false}>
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
      <span fg={color(theme.borderSubtle)}>│ </span>
      <span fg={color(theme.textMuted)}>{truncateMiddle(row.text, Math.max(6, width - 2))}</span>
    </text>
  )
}
