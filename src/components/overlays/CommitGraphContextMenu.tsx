import type { GitCommitGraphItem } from "../../git/types"
import type { Theme } from "../../theme"
import { COMMIT_GRAPH_ACTIONS, type CommitGraphAction } from "../../tree/commitGraph"
import { ActionMenu } from "./ActionMenu"

export interface CommitGraphContextMenuProps {
  commit: GitCommitGraphItem
  x: number
  y: number
  selectedIndex: number
  termWidth: number
  termHeight: number
  theme: Theme
  nerdIcons: boolean
  onHoverIndex: (index: number) => void
  onSelectAction: (action: CommitGraphAction) => void
  onClose: () => void
}

/** Right-click menu for one commit in the graph. */
export function CommitGraphContextMenu({ commit, ...rest }: CommitGraphContextMenuProps) {
  return (
    <ActionMenu
      title={`Commit ${commit.sha.slice(0, 7)}`}
      hint={<text selectable={false} wrapMode="none" fg={rest.theme.textMuted}>{commit.relativeDate}</text>}
      items={COMMIT_GRAPH_ACTIONS}
      rowIdPrefix="commit-graph-action:"
      {...rest}
    />
  )
}
