import type { GitFileEntry } from "../../git/types"
import type { DialogChoice } from "../../hooks/types"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import type { DiffChunk } from "../../tree/types"
import { DialogFrame, dialogTextWidth } from "../ui/DialogFrame"
import { DialogButton } from "../ui/DialogButton"

export interface DiscardConfirmModalProps {
  entry: GitFileEntry
  chunk?: DiffChunk
  termWidth: number
  termHeight: number
  theme: Theme
  choice: DialogChoice
  onConfirm: () => void
  onCancel: () => void
}

export function DiscardConfirmModal({
  entry,
  chunk,
  termWidth,
  termHeight,
  theme,
  choice,
  onConfirm,
  onCancel,
}: DiscardConfirmModalProps) {
  const isChunkRevert = chunk !== undefined && entry.section !== "untracked"
  const actionLabel = isChunkRevert
    ? `Revert chunk ${chunk.index + 1}`
    : entry.section === "untracked"
      ? "Delete untracked file"
      : entry.section === "conflicts"
        ? "Reset conflict markers"
        : "Discard unstaged changes"
  const targetText = isChunkRevert
    ? `${entry.path} (+${chunk.additions} -${chunk.deletions})`
    : entry.path

  return (
    <DialogFrame
      title={`${actionLabel}?`}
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
      <text selectable={false} fg={theme.text}>{truncateMiddle(targetText, dialogTextWidth(termWidth))}</text>
      <text selectable={false} fg={theme.textMuted}>This operation cannot be undone.</text>
    </DialogFrame>
  )
}
