import type { GitStashItem } from "../../git/types"
import type { StashActionId, StashActionItem } from "../../hooks/useStashes"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import { PickerModal } from "./PickerModal"

export interface StashContextMenuProps {
  stash: GitStashItem
  actions: readonly StashActionItem[]
  x: number
  y: number
  selectedIndex: number
  termWidth: number
  termHeight: number
  theme: Theme
  onHoverIndex: (index: number) => void
  onSelectAction: (actionId: StashActionId) => void
  onClose: () => void
}

/** Right-click menu for one stash, the same popup as the file and commit graph menus. */
export function StashContextMenu({
  stash,
  actions,
  x,
  y,
  selectedIndex,
  termWidth,
  termHeight,
  theme,
  onHoverIndex,
  onSelectAction,
  onClose,
}: StashContextMenuProps) {
  const maxWidth = Math.max(1, Math.min(36, termWidth - 2))

  return (
    <PickerModal
      title={<span fg={theme.textMuted}>{stash.ref}</span>}
      theme={theme}
      termWidth={termWidth}
      termHeight={termHeight}
      minWidth={Math.min(26, maxWidth)}
      maxWidth={maxWidth}
      paddingX={1}
      anchor={{ x, y }}
      groups={[{ items: actions }]}
      idOf={(item) => item.id}
      rowIdPrefix="stash-action:"
      selectedIndex={selectedIndex}
      onHoverIndex={onHoverIndex}
      onSelect={(item) => onSelectAction(item.id)}
      onClose={onClose}
      emptyText="No actions"
      selectedBg="active"
      renderRow={(item, selected, width) => (
        <>
          <text selectable={false} fg={item.destructive ? theme.error : selected ? theme.primary : theme.text}>
            {truncateMiddle(item.label, Math.max(0, width - 4))}
          </text>
          <text selectable={false} fg={theme.textMuted}>{item.shortcut}</text>
        </>
      )}
    />
  )
}
