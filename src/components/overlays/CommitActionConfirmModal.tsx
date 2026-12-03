import type { GitCommitGraphItem } from "../../git/types"
import type { DialogChoice } from "../../hooks/types"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import { DialogFrame, dialogTextWidth } from "../ui/DialogFrame"
import { DialogButton } from "../ui/DialogButton"

export interface CommitActionConfirmModalProps {
  commit: GitCommitGraphItem
  action: "checkout" | "cherry-pick"
  termWidth: number
  termHeight: number
  theme: Theme
  choice: DialogChoice
  onConfirm: () => void
  onCancel: () => void
}

export function CommitActionConfirmModal({
  commit,
  action,
  termWidth,
  termHeight,
  theme,
  choice,
  onConfirm,
  onCancel,
}: CommitActionConfirmModalProps) {
  const title = action === "checkout" ? "Check out this commit" : "Cherry-pick this commit"
  const effect =
    action === "checkout"
      ? "Leaves your current branch (detached HEAD)."
      : "Adds a copy of it to your current branch."

  return (
    <DialogFrame
      title={`${title}?`}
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
      <text selectable={false} fg={theme.text}>{truncateMiddle(`${commit.sha.slice(0, 7)} ${commit.subject}`, dialogTextWidth(termWidth))}</text>
      <text selectable={false} fg={theme.textMuted}>{truncateMiddle(effect, dialogTextWidth(termWidth))}</text>
    </DialogFrame>
  )
}
