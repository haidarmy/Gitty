import type { GitCommitGraphItem } from "../../git/types"
import type { Theme } from "../../theme"
import { COMMIT_GRAPH_ACTIONS, type CommitGraphAction } from "../../tree/commitGraph"
import { truncateMiddle } from "../../tree/text"
import { PickerModal } from "./PickerModal"

export interface CommitGraphContextMenuProps {
  commit: GitCommitGraphItem
  x: number
  y: number
  selectedIndex: number
  termWidth: number
  termHeight: number
  theme: Theme
  onHoverIndex: (index: number) => void
  onSelectAction: (action: CommitGraphAction) => void
  onClose: () => void
}

export function CommitGraphContextMenu({
  commit,
  x,
  y,
  selectedIndex,
  termWidth,
  termHeight,
  theme,
  onHoverIndex,
  onSelectAction,
  onClose,
}: CommitGraphContextMenuProps) {
  const maxWidth = Math.max(1, termWidth - 2)

  return (
    <PickerModal
      title={<span fg={theme.textMuted}>Commit {commit.sha.slice(0, 7)}</span>}
      hint="[Enter] Run  [Esc] Back"
      theme={theme}
      termWidth={termWidth}
      termHeight={termHeight}
      minWidth={Math.min(34, maxWidth)}
      maxWidth={maxWidth}
      paddingX={1}
      anchor={{ x, y }}
      groups={[{ items: COMMIT_GRAPH_ACTIONS }]}
      idOf={(item) => item.id}
      rowIdPrefix="commit-graph-action:"
      selectedIndex={selectedIndex}
      onHoverIndex={onHoverIndex}
      onSelect={(item) => onSelectAction(item.id)}
      onClose={onClose}
      emptyText="No actions"
      selectedBg="active"
      renderRow={(item, selected, width) => (
        <>
          <text selectable={false} fg={selected ? theme.primary : theme.text}>
            {truncateMiddle(item.label, Math.max(0, width - 4))}
          </text>
          <text selectable={false} fg={theme.textMuted}>[{item.shortcut}]</text>
        </>
      )}
    />
  )
}
