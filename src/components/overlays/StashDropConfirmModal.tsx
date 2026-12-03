import type { GitStashItem } from "../../git/types"
import type { DialogChoice } from "../../hooks/types"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import { DialogFrame, dialogTextWidth } from "../ui/DialogFrame"
import { DialogButton } from "../ui/DialogButton"

export interface StashDropConfirmModalProps {
  stash: GitStashItem
  termWidth: number
  termHeight: number
  theme: Theme
  choice: DialogChoice
  onConfirm: () => void
  onCancel: () => void
}

export function StashDropConfirmModal({
  stash,
  termWidth,
  termHeight,
  theme,
  choice,
  onConfirm,
  onCancel,
}: StashDropConfirmModalProps) {

  return (
    <DialogFrame
      title={`Drop ${stash.ref}?`}
      bodyRows={2}
      termWidth={termWidth}
      termHeight={termHeight}
      theme={theme}
      onClose={onCancel}
      actions={
        <>
          <DialogButton theme={theme} label="Cancel" active={choice === "cancel"} onPress={onCancel} />
          <DialogButton theme={theme} label="Confirm" active={choice === "confirm"} onPress={onConfirm} />
        </>
      }
    >
      <text selectable={false} fg={theme.text}>{truncateMiddle(stash.message, dialogTextWidth(termWidth))}</text>
      <text selectable={false} fg={theme.textMuted}>This stash entry will be permanently removed.</text>
    </DialogFrame>
  )
}
