import type { GitStashItem } from "../../git/types"
import type { StashActionId, StashActionItem } from "../../hooks/useStashes"
import type { Theme } from "../../theme"
import { ActionMenu } from "./ActionMenu"

export interface StashContextMenuProps {
  stash: GitStashItem
  actions: readonly StashActionItem[]
  x: number
  y: number
  selectedIndex: number
  termWidth: number
  termHeight: number
  theme: Theme
  nerdIcons: boolean
  onHoverIndex: (index: number) => void
  onSelectAction: (actionId: StashActionId) => void
  onClose: () => void
}

/** Right-click menu for one stash, the same popup as the file and commit graph menus. */
export function StashContextMenu({ stash, actions, ...rest }: StashContextMenuProps) {
  return (
    <ActionMenu
      title={stash.ref}
      hint={<text selectable={false} wrapMode="none" fg={rest.theme.textMuted}>{stash.relTime}</text>}
      items={actions}
      rowIdPrefix="stash-action:"
      {...rest}
    />
  )
}
