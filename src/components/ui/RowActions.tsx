import type { Theme } from "../../theme"
import type { RowAction, RowActionId } from "../../tree/rowActions"
import { TextButton } from "./TextButton"

export interface RowActionsProps {
  actions: readonly RowAction[]
  theme: Theme
  onAction: (id: RowActionId) => void
}

/** The icons a hovered or selected sidebar row shows on its right. */
export function RowActions({ actions, theme, onAction }: RowActionsProps) {
  if (actions.length === 0) return null
  return (
    <box flexDirection="row" flexShrink={0} gap={1}>
      {actions.map((action) => (
        <TextButton
          key={action.id}
          theme={theme}
          onPress={(event) => {
            event.stopPropagation()
            if (event.button === 0) onAction(action.id)
          }}
        >
          {action.glyph}
        </TextButton>
      ))}
    </box>
  )
}
