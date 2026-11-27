import type { Theme } from "../../theme"

export interface FilterBarProps {
  theme: Theme
  filterOpen: boolean
  filterQuery: string
  onFilterChange: (q: string) => void
  onFilterSubmit: () => void
  onFocusFilter?: () => void
}

export function FilterBar({
  theme,
  filterOpen,
  filterQuery,
  onFilterChange,
  onFilterSubmit,
  onFocusFilter,
}: FilterBarProps) {
  return (
    <box
      height={1}
      flexShrink={0}
      flexDirection="row"
      paddingLeft={1}
      paddingRight={1}
      backgroundColor={theme.backgroundElement}
      onMouseDown={(event) => {
        event.stopPropagation()
        onFocusFilter?.()
      }}
    >
      <text selectable={false} fg={theme.primary}>/ </text>
      <input
        value={filterQuery}
        placeholder="filter files..."
        focused={filterOpen}
        onInput={onFilterChange}
        onSubmit={() => onFilterSubmit()}
        backgroundColor={theme.backgroundElement}
        focusedBackgroundColor={theme.backgroundActive}
        textColor={theme.text}
        cursorColor={theme.primary}
        flexGrow={1}
      />
    </box>
  )
}
