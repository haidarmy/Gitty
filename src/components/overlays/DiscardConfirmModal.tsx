import type { GitFileEntry } from "../../git/types"
import type { DialogChoice } from "../../hooks/types"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import type { DiffChunk } from "../../tree/types"
import { DialogFrame, dialogTextWidth } from "../ui/DialogFrame"
import { DialogButton } from "../ui/DialogButton"

export interface DiscardConfirmModalProps {
  entry: GitFileEntry
  /** A whole section: discard or delete every one of these. */
  entries?: readonly GitFileEntry[]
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
  entries,
  chunk,
  termWidth,
  termHeight,
  theme,
  choice,
  onConfirm,
  onCancel,
}: DiscardConfirmModalProps) {
  const isChunkRevert = chunk !== undefined && entry.section !== "untracked"
  const many = entries && entries.length > 1 ? entries : undefined
  const actionLabel = many
    ? entry.section === "untracked"
      ? `Delete ${many.length} untracked files`
      : `Discard changes in ${many.length} files`
    : isChunkRevert
    ? `Revert chunk ${chunk.index + 1}`
    : entry.section === "untracked"
      ? "Delete untracked file"
      : entry.section === "conflicts"
        ? "Reset conflict markers"
        : "Discard unstaged changes"
  const targetText = many
    ? `${entry.path} and ${many.length - 1} more`
    : isChunkRevert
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
