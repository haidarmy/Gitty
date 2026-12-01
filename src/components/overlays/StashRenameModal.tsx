import type { GitStashItem } from "../../git/types"
import type { Theme } from "../../theme"
import { ModalBackdrop } from "./ModalBackdrop"

export interface StashRenameModalProps {
  stash: GitStashItem
  value: string
  termWidth: number
  termHeight: number
  theme: Theme
  onChange: (value: string) => void
  onSubmit: () => void
  onCancel: () => void
}

export function StashRenameModal({
  stash,
  value,
  termWidth,
  termHeight,
  theme,
  onChange,
  onSubmit,
  onCancel,
}: StashRenameModalProps) {
  const modalWidth = Math.min(68, Math.max(40, termWidth - 6))
  const modalHeight = 9
  const left = Math.max(1, Math.floor((termWidth - modalWidth) / 2))
  const top = Math.max(1, Math.floor((termHeight - modalHeight) / 2))

  return (
    <>
      <ModalBackdrop termWidth={termWidth} termHeight={termHeight} onClose={onCancel} />
      <box
        position="absolute"
        left={left}
      top={top}
      width={modalWidth}
      height={modalHeight}
      zIndex={20}
      border={true}
      borderStyle="rounded"
      borderColor={theme.primary}
      backgroundColor={theme.backgroundPanel}
      paddingLeft={1}
      paddingRight={1}
      flexDirection="column"
      justifyContent="space-between"
      onMouseDown={(event) => event.stopPropagation()}
    >
      <box flexDirection="row" justifyContent="space-between" height={1}>
        <text selectable={false} fg={theme.text}>
          <b>Rename {stash.ref}</b>
        </text>
        <text
          selectable={false}
          fg={theme.textMuted}
          onMouseDown={(event) => {
            event.stopPropagation()
            onCancel()
          }}
        >
          esc
        </text>
      </box>

      <box
        height={3}
        border={true}
        borderStyle="rounded"
        borderColor={theme.border}
        paddingLeft={1}
        paddingRight={1}
        backgroundColor={theme.backgroundPanel}
      >
        <input
          value={value}
          focused={true}
          placeholder="Stash message..."
          onInput={onChange}
          onSubmit={onSubmit}
          backgroundColor={theme.backgroundPanel}
          focusedBackgroundColor={theme.backgroundPanel}
          textColor={theme.text}
          cursorColor={theme.primary}
          flexGrow={1}
        />
      </box>

      <box flexDirection="row" gap={2} height={1}>
        <text
          selectable={false}
          fg={theme.primary}
          onMouseDown={(event) => {
            event.stopPropagation()
            onSubmit()
          }}
        >
          <b>[Enter] Save</b>
        </text>
        <text
          selectable={false}
          fg={theme.textMuted}
          onMouseDown={(event) => {
            event.stopPropagation()
            onCancel()
          }}
        >
          [Esc] Cancel
        </text>
      </box>
      </box>
    </>
  )
}
