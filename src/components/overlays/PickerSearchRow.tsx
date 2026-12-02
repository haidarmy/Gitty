import type { Theme } from "../../theme"

export interface PickerSearch {
  value: string
  placeholder: string
  onChange: (value: string) => void
  onSubmit?: () => void
  /** Defaults to true: pickers type straight into search. */
  focused?: boolean
  onFocus?: () => void
}

export interface PickerSearchRowProps {
  search: PickerSearch
  theme: Theme
  paddingX: number
  onSubmit: () => void
}

export function PickerSearchRow({ search, theme, paddingX, onSubmit }: PickerSearchRowProps) {
  return (
    <>
      <box
        height={1}
        flexShrink={0}
        paddingLeft={paddingX}
        paddingRight={paddingX}
        flexDirection="row"
        backgroundColor={theme.backgroundPanel}
        onMouseDown={search.onFocus}
      >
        <input
          value={search.value}
          placeholder={search.placeholder}
          focused={search.focused ?? true}
          onInput={search.onChange}
          onSubmit={onSubmit}
          backgroundColor={theme.backgroundPanel}
          focusedBackgroundColor={theme.backgroundPanel}
          textColor={theme.text}
          cursorColor={theme.primary}
          flexGrow={1}
        />
      </box>
      <box height={1} flexShrink={0} />
    </>
  )
}
