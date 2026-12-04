import type { StashesApi } from "../../hooks/useStashes"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import { LoadingLabel } from "../ui/LoadingLabel"
import { StashRow } from "../ui/StashRow"
import { PickerModal } from "./PickerModal"

export interface StashPickerModalProps {
  stashes: StashesApi
  nerdIcons: boolean
  termWidth: number
  termHeight: number
  theme: Theme
}

const PADDING_X = 2
const ACTION_HINT = "a apply  p pop  r rename  d drop  ←/→ tree  / search"

export function StashPickerModal({ stashes, nerdIcons, termWidth, termHeight, theme }: StashPickerModalProps) {
  const { stashRows: rows, stashQuery: query } = stashes
  const maxWidth = Math.max(1, Math.min(termWidth - 2, 84))
  const contentWidth = Math.max(1, Math.min(maxWidth, termWidth - 4) - PADDING_X * 2 - 2)

  return (
    <PickerModal
      title={
        <>
          Stashes
          <LoadingLabel active={stashes.loadingStashes} nerdIcons={nerdIcons} theme={theme} />
        </>
      }
      hint="esc"
      footer={
        <text selectable={false} wrapMode="none" fg={theme.textMuted}>
          {truncateMiddle(stashes.searchFocused ? "esc clear search" : ACTION_HINT, contentWidth)}
        </text>
      }
      theme={theme}
      termWidth={termWidth}
      termHeight={termHeight}
      minWidth={Math.min(52, maxWidth)}
      maxWidth={maxWidth}
      maxHeight={Math.min(24, Math.max(12, termHeight - 4))}
      paddingX={PADDING_X}
      search={{
        value: query,
        placeholder: "Press / to search stashes and files",
        onChange: (next) => {
          stashes.setStashQuery(next)
          stashes.setStashSelectedIndex(0)
        },
        focused: stashes.searchFocused,
        onFocus: () => stashes.setSearchFocused(true),
      }}
      groups={[{ items: rows }]}
      idOf={(row) => row.id}
      rowIdPrefix=""
      selectedIndex={stashes.stashSelectedIndex}
      onHoverIndex={stashes.setStashSelectedIndex}
      onSelect={(row) => {
        const index = rows.findIndex((item) => item.id === row.id)
        if (index >= 0) stashes.setStashSelectedIndex(index)
        if (row.kind === "stash") void stashes.runStashAction(row.stash, "open")
        else if (row.kind === "dir") stashes.toggleStashDir(row.stash.oid, row.dirPath)
        else if (row.kind === "file") stashes.openStashFile(row.stash, row.entry, true)
      }}
      onContextMenu={(row, x, y) => {
        if (row.kind !== "status") stashes.openStashActions(row.stash, x, y)
      }}
      onClose={stashes.closeStashes}
      emptyText={stashes.loadingStashes ? "Loading stashes…" : stashes.stashes.length === 0 ? "No stashes" : "No matching stashes"}
      renderRow={(row, selected, width) => (
        <StashRow
          row={row}
          inverted={selected}
          width={width}
          nerdIcons={nerdIcons}
          theme={theme}
          onToggleStash={(item) => void stashes.toggleStashExpanded(item.stash)}
        />
      )}
    />
  )
}
