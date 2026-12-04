import type { Theme } from "../../theme"
import type { RowAction, RowActionId } from "../../tree/rowActions"
import { TextButton } from "./TextButton"

export interface RowActionsProps {
  actions: readonly RowAction[]
  theme: Theme
  onAction: (id: RowActionId) => void
  /** The hovered icon's label, or undefined once the pointer leaves it. */
  onHint?: (label: string | undefined) => void
}

/** The icons on the right of a sidebar section header. */
export function RowActions({ actions, theme, onAction, onHint }: RowActionsProps) {
  if (actions.length === 0) return null
  return (
    <box flexDirection="row" flexShrink={0} gap={1}>
      {actions.map((action) => (
        <TextButton
          key={action.id}
          theme={theme}
          bold
          onHover={(hovered) => onHint?.(hovered ? action.label : undefined)}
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
