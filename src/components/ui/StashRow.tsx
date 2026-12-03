import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import type { StashPickerRow } from "../../tree/types"
import { TreeChildRow } from "./TreeChildRow"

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
    const refTag = row.stash.ref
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

  return <TreeChildRow row={row} inverted={inverted} width={width} nerdIcons={nerdIcons} theme={theme} />
}
