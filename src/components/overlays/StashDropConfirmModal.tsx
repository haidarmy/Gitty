import type { GitStashItem } from "../../git/types"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import { DialogFrame, dialogTextWidth } from "../ui/DialogFrame"
import { KeyHint } from "../ui/KeyHint"

export interface StashDropConfirmModalProps {
  stash: GitStashItem
  termWidth: number
  termHeight: number
  theme: Theme
  onConfirm: () => void
  onCancel: () => void
}

export function StashDropConfirmModal({
  stash,
  termWidth,
  termHeight,
  theme,
  onConfirm,
  onCancel,
}: StashDropConfirmModalProps) {

  return (
    <DialogFrame
      title={`Drop ${stash.ref}?`}
      titleColor={theme.error}
      bodyRows={2}
      termWidth={termWidth}
      termHeight={termHeight}
      theme={theme}
      onClose={onCancel}
      actions={
        <>
          <KeyHint theme={theme} keyName="y/enter" label="confirm" fg={theme.error} onPress={onConfirm} />
          <KeyHint theme={theme} keyName="n/esc" label="cancel" onPress={onCancel} />
        </>
      }
    >
      <text selectable={false} fg={theme.text}>{truncateMiddle(stash.message, dialogTextWidth(termWidth))}</text>
      <text selectable={false} fg={theme.textMuted}>This stash entry will be permanently removed.</text>
    </DialogFrame>
  )
}
