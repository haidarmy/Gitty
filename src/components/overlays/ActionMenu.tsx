import type { ReactNode } from "react"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import type { ActionMenuItem } from "../../tree/types"
import { actionIcon } from "../../uiIcons"
import { ACCENT_BAR } from "../ui/accentBar"
import { PickerModal, type PickerGroup } from "./PickerModal"


/** Splits the items where their group changes, keeping their order. */
export function groupMenuItems<T extends string>(
  items: readonly ActionMenuItem<T>[],
): PickerGroup<ActionMenuItem<T>>[] {
  const groups: ActionMenuItem<T>[][] = []
  for (const item of items) {
    const last = groups[groups.length - 1]
    if (last && last[0]!.group === item.group) last.push(item)
    else groups.push([item])
  }
  return groups.map((group) => ({ items: group }))
}

export interface ActionMenuProps<T extends string> {
  title: string
  /** Right side of the header, such as counts or a date. */
  hint?: ReactNode
  items: readonly ActionMenuItem<T>[]
  rowIdPrefix?: string
  x: number
  y: number
  selectedIndex: number
  termWidth: number
  termHeight: number
  theme: Theme
  /** Draw item icons as Codicons. */
  nerdIcons: boolean
  onHoverIndex: (index: number) => void
  onSelectAction: (action: T) => void
  onClose: () => void
}

/** The right-click menu: a header, grouped rows with icons, the key on the right. */
export function ActionMenu<T extends string>({
  title,
  hint,
  items,
  rowIdPrefix = "ctx:",
  x,
  y,
  selectedIndex,
  termWidth,
  termHeight,
  theme,
  nerdIcons,
  onHoverIndex,
  onSelectAction,
  onClose,
}: ActionMenuProps<T>) {
  const maxWidth = Math.max(1, Math.min(38, termWidth - 2))
  return (
    <PickerModal
      title={<span fg={theme.text}>{truncateMiddle(title, 24)}</span>}
      hint={hint}
      theme={theme}
      termWidth={termWidth}
      termHeight={termHeight}
      minWidth={Math.min(30, maxWidth)}
      maxWidth={maxWidth}
      paddingX={1}
      anchor={{ x, y }}
      backdrop={true}
      dividers
      groups={groupMenuItems(items)}
      idOf={(item) => item.id}
      rowIdPrefix={rowIdPrefix}
      selectedIndex={selectedIndex}
      onHoverIndex={onHoverIndex}
      onSelect={(item) => onSelectAction(item.id)}
      onClose={onClose}
      emptyText="No actions"
      selectedBg="active"
      renderRow={(item, selected, width) => {
        const fg = item.danger ? theme.error : theme.text
        const label = truncateMiddle(item.label, Math.max(4, width - 8))
        return (
          <>
            <text selectable={false} wrapMode="none">
              <span fg={theme.primary}>{selected ? ACCENT_BAR : " "}</span>
              <span fg={item.danger ? theme.error : selected ? theme.primary : theme.textMuted}>{` ${actionIcon(item.icon, nerdIcons)}  `}</span>
              {selected ? <b fg={fg}>{label}</b> : <span fg={fg}>{label}</span>}
            </text>
            <text selectable={false} fg={theme.textMuted}>{item.shortcut}</text>
          </>
        )
      }}
    />
  )
}
