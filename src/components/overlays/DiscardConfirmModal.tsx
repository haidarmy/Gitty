import type { GitFileEntry } from "../../git/types"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import type { DiffChunk } from "../../tree/types"
import { ModalBackdrop } from "./ModalBackdrop"

export interface DiscardConfirmModalProps {
  entry: GitFileEntry
  chunk?: DiffChunk
  termWidth: number
  termHeight: number
  theme: Theme
  onConfirm: () => void
  onCancel: () => void
}

export function DiscardConfirmModal({
  entry,
  chunk,
  termWidth,
  termHeight,
  theme,
  onConfirm,
  onCancel,
}: DiscardConfirmModalProps) {
  const modalWidth = Math.min(64, Math.max(36, termWidth - 6))
  const modalHeight = 7
  const left = Math.max(1, Math.floor((termWidth - modalWidth) / 2))
  const top = Math.max(1, Math.floor((termHeight - modalHeight) / 2))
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
        borderColor={theme.error}
        backgroundColor={theme.backgroundPanel}
        paddingLeft={1}
        paddingRight={1}
        flexDirection="column"
        justifyContent="space-between"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <text selectable={false} fg={theme.error}>
          <b>{actionLabel}?</b>
        </text>
        <text selectable={false} fg={theme.text}>
          {truncateMiddle(targetText, modalWidth - 4)}
        </text>
        <text selectable={false} fg={theme.textMuted}>This operation cannot be undone.</text>
        <box flexDirection="row" gap={2}>
          <text
            selectable={false}
            fg={theme.error}
            onMouseDown={(event) => {
              event.stopPropagation()
              onConfirm()
            }}
          >
            <b>[y/Enter] Confirm</b>
          </text>
          <text
            selectable={false}
            fg={theme.textMuted}
            onMouseDown={(event) => {
              event.stopPropagation()
              onCancel()
            }}
          >
            [n/Esc] Cancel
          </text>
        </box>
      </box>
    </>
  )
}
