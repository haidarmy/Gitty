import type { GitStashItem } from "../../git/types"
import type { Theme } from "../../theme"
import { ACCENT_BORDER_CHARS } from "../ui/accentBar"
import { DialogFrame } from "../ui/DialogFrame"
import { KeyHint } from "../ui/KeyHint"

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

  return (
    <DialogFrame
      title={`Rename ${stash.ref}`}
      bodyRows={3}
      maxWidth={68}
      termWidth={termWidth}
      termHeight={termHeight}
      theme={theme}
      onClose={onCancel}
      actions={
        <>
          <KeyHint theme={theme} keyName="enter" label="save" fg={theme.primary} onPress={onSubmit} />
          <KeyHint theme={theme} keyName="esc" label="cancel" onPress={onCancel} />
        </>
      }
    >
      <box
        height={3}
        justifyContent="center"
        paddingLeft={1}
        paddingRight={1}
        border={["left"]}
        customBorderChars={ACCENT_BORDER_CHARS}
        borderColor={theme.primary}
        backgroundColor={theme.backgroundElement}
      >
        <input
          value={value}
          focused={true}
          placeholder="Stash message"
          onInput={onChange}
          onSubmit={onSubmit}
          backgroundColor={theme.backgroundElement}
          focusedBackgroundColor={theme.backgroundElement}
          textColor={theme.text}
          cursorColor={theme.primary}
        />
      </box>
    </DialogFrame>
  )
}
