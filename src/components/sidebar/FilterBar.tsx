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
      paddingLeft={2}
      paddingRight={2}
      backgroundColor={theme.backgroundElement}
      onMouseDown={(event) => {
        event.stopPropagation()
        onFocusFilter?.()
      }}
    >
      <text selectable={false} fg={theme.primary}>/ </text>
      <input
        value={filterQuery}
        placeholder="Filter files"
        focused={filterOpen}
        onInput={onFilterChange}
        onSubmit={() => onFilterSubmit()}
        backgroundColor={theme.backgroundElement}
        focusedBackgroundColor={theme.backgroundElement}
        textColor={theme.text}
        cursorColor={theme.primary}
        flexGrow={1}
      />
    </box>
  )
}
