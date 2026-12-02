import type { GitCommitGraphItem } from "../../git/types"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import { DialogFrame, dialogTextWidth } from "../ui/DialogFrame"
import { KeyHint } from "../ui/KeyHint"

export interface CommitActionConfirmModalProps {
  commit: GitCommitGraphItem
  action: "checkout" | "cherry-pick"
  termWidth: number
  termHeight: number
  theme: Theme
  onConfirm: () => void
  onCancel: () => void
}

export function CommitActionConfirmModal({
  commit,
  action,
  termWidth,
  termHeight,
  theme,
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
      titleColor={theme.warning}
      bodyRows={2}
      termWidth={termWidth}
      termHeight={termHeight}
      theme={theme}
      onClose={onCancel}
      actions={
        <>
          <KeyHint theme={theme} keyName="y/enter" label="confirm" fg={theme.warning} onPress={onConfirm} />
          <KeyHint theme={theme} keyName="n/esc" label="cancel" onPress={onCancel} />
        </>
      }
    >
      <text selectable={false} fg={theme.text}>{truncateMiddle(`${commit.sha.slice(0, 7)} ${commit.subject}`, dialogTextWidth(termWidth))}</text>
      <text selectable={false} fg={theme.textMuted}>{truncateMiddle(effect, dialogTextWidth(termWidth))}</text>
    </DialogFrame>
  )
}
