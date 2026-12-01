import type { Theme, ThemeMode } from "../../theme"
import { getTheme } from "../../theme"
import { PickerModal } from "./PickerModal"

export interface ThemePickerModalProps {
  themes: readonly string[]
  selectedIndex: number
  activeThemeName: string
  themeMode: ThemeMode
  query: string
  termWidth: number
  termHeight: number
  theme: Theme
  onQueryChange: (q: string) => void
  onSelectTheme: (name: string) => void
  onHoverIndex: (index: number) => void
  onClose: () => void
}

export function ThemePickerModal({
  themes,
  selectedIndex,
  activeThemeName,
  themeMode,
  query,
  termWidth,
  termHeight,
  theme,
  onQueryChange,
  onSelectTheme,
  onHoverIndex,
  onClose,
}: ThemePickerModalProps) {
  return (
    <PickerModal
      title={`Select Theme (${themes.length})`}
      hint="[Enter] Apply  [Esc] Revert"
      theme={theme}
      termWidth={termWidth}
      termHeight={termHeight}
      minWidth={38}
      maxWidth={60}
      maxHeight={Math.min(22, Math.max(10, termHeight - 4))}
      search={{
        value: query,
        placeholder: "filter 34 themes (catppuccin, dracula, tokyonight...)",
        onChange: onQueryChange,
      }}
      groups={[{ items: themes }]}
      idOf={(name) => name}
      rowIdPrefix="theme-opt:"
      selectedIndex={selectedIndex}
      onHoverIndex={onHoverIndex}
      onSelect={onSelectTheme}
      onClose={onClose}
      emptyText="No matching themes"
      renderRow={(name, selected) => {
        const swatch = getTheme(name, themeMode)
        const isSaved = name === activeThemeName
        const muted = selected ? theme.backgroundPanel : theme.textMuted
        return (
          <>
            <text selectable={false}>
              {selected ? <span fg={theme.backgroundPanel}>▸ </span> : <span> </span>}
              <span fg={selected ? theme.backgroundPanel : theme.text}>{name}</span>
              {isSaved ? <span fg={muted}> (current)</span> : null}
            </text>
            <text selectable={false}>
              <span fg={swatch.primary}>●</span>{" "}
              <span fg={swatch.secondary}>●</span>{" "}
              <span fg={swatch.diffAdded}>●</span>{" "}
              <span fg={swatch.diffRemoved}>●</span>
            </text>
          </>
        )
      }}
    />
  )
}
