import { detectNerdFontSupport } from "../../icons"
import type { Theme } from "../../theme"
import { filterSettings, settingValue, type SettingItem, type SettingValues } from "../../tree/settings"
import { truncateMiddle } from "../../tree/text"
import { PickerModal, type PickerGroup } from "./PickerModal"

export const SETTINGS_SUPPORT_NERD = detectNerdFontSupport()

export interface SettingsModalProps {
  query: string
  selectedIndex: number
  values: SettingValues
  supportsNerdFonts: boolean
  termWidth: number
  termHeight: number
  theme: Theme
  onQueryChange: (query: string) => void
  onHoverIndex: (index: number) => void
  onSelect: (item: SettingItem) => void
  onClose: () => void
}

function groupSettings(items: readonly SettingItem[]): PickerGroup<SettingItem>[] {
  const groups: PickerGroup<SettingItem>[] = []
  for (const item of items) {
    const last = groups[groups.length - 1]
    if (last && last.title === item.section) (last.items as SettingItem[]).push(item)
    else groups.push({ title: item.section, items: [item] })
  }
  return groups
}

/** Same surface as the command palette; Enter changes the highlighted setting and the menu stays open. */
export function SettingsModal({
  query, selectedIndex, values, supportsNerdFonts, termWidth, termHeight, theme,
  onQueryChange, onHoverIndex, onSelect, onClose,
}: SettingsModalProps) {
  const items = filterSettings(query, supportsNerdFonts)
  return (
    <PickerModal
      title="Settings"
      hint={
        <text
          selectable={false}
          fg={theme.textMuted}
          onMouseDown={(event) => {
            event.stopPropagation()
            onClose()
          }}
        >
          esc
        </text>
      }
      theme={theme}
      termWidth={termWidth}
      termHeight={termHeight}
      minWidth={44}
      maxWidth={72}
      maxHeight={Math.min(26, Math.max(12, termHeight - 4))}
      search={{ value: query, placeholder: "Search settings", onChange: onQueryChange }}
      groups={groupSettings(items)}
      idOf={(item) => item.id}
      rowIdPrefix="setting:"
      selectedIndex={selectedIndex}
      onHoverIndex={onHoverIndex}
      onSelect={onSelect}
      onClose={onClose}
      emptyText="No matching settings"
      renderRow={(item, selected, width) => {
        const value = settingValue(item.id, values)
        const valueWidth = Math.min(24, value.length)
        return (
          <>
            <text selectable={false} fg={selected ? theme.backgroundPanel : theme.text}>
              {truncateMiddle(item.label, Math.max(12, width - valueWidth - 2))}
            </text>
            <text selectable={false} fg={selected ? theme.backgroundPanel : theme.primary}>
              {truncateMiddle(value, valueWidth)}
            </text>
          </>
        )
      }}
    />
  )
}
