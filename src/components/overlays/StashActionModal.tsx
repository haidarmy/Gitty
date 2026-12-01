import type { GitStashItem } from "../../git/types"
import type { StashActionId, StashActionItem } from "../../hooks/useStashes"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import { PickerModal } from "./PickerModal"

export interface StashActionModalProps {
  stash: GitStashItem
  actions: readonly StashActionItem[]
  selectedIndex: number
  query: string
  termWidth: number
  termHeight: number
  theme: Theme
  onQueryChange: (q: string) => void
  onSelectAction: (actionId: StashActionId) => void
  onHoverIndex: (index: number) => void
  onClose: () => void
}

export function StashActionModal({
  stash,
  actions,
  selectedIndex,
  query,
  termWidth,
  termHeight,
  theme,
  onQueryChange,
  onSelectAction,
  onHoverIndex,
  onClose,
}: StashActionModalProps) {
  return (
    <PickerModal
      title={`Stash: ${stash.ref}`}
      hint="[Enter] Run  [Esc] Back"
      theme={theme}
      termWidth={termWidth}
      termHeight={termHeight}
      minWidth={46}
      maxWidth={68}
      maxHeight={Math.min(18, Math.max(12, termHeight - 4))}
      search={{
        value: query,
        placeholder: "filter stash actions...",
        onChange: onQueryChange,
      }}
      groups={[{ title: truncateMiddle(stash.message, 60), items: actions }]}
      idOf={(action) => action.id}
      rowIdPrefix="stash-action:"
      selectedIndex={selectedIndex}
      onHoverIndex={onHoverIndex}
      onSelect={(action) => onSelectAction(action.id)}
      onClose={onClose}
      emptyText="No matching actions"
      renderRow={(action, selected) => (
        <>
          <text
            selectable={false}
            fg={
              selected
                ? theme.backgroundPanel
                : action.destructive
                  ? theme.error
                  : theme.text
            }
          >
            {action.label}
          </text>
          <text selectable={false} fg={selected ? theme.backgroundPanel : theme.textMuted}>
            {action.detail}
          </text>
        </>
      )}
    />
  )
}
