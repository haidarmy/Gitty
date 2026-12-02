import type { GitCommitGraphItem } from "../../git/types"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import { ModalBackdrop } from "./ModalBackdrop"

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
  const width = Math.min(64, Math.max(36, termWidth - 6))
  const height = 7
  const title = action === "checkout" ? "Check out this commit" : "Cherry-pick this commit"
  const effect =
    action === "checkout"
      ? "Leaves your current branch (detached HEAD)."
      : "Adds a copy of it to your current branch."

  return (
    <>
      <ModalBackdrop termWidth={termWidth} termHeight={termHeight} onClose={onCancel} />
      <box
        position="absolute"
        left={Math.max(1, Math.floor((termWidth - width) / 2))}
        top={Math.max(1, Math.floor((termHeight - height) / 2))}
        width={width}
        height={height}
        zIndex={20}
        border={true}
        borderStyle="rounded"
        borderColor={theme.warning}
        backgroundColor={theme.backgroundPanel}
        paddingLeft={1}
        paddingRight={1}
        flexDirection="column"
        justifyContent="space-between"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <text selectable={false} fg={theme.warning}>
          <b>{title}?</b>
        </text>
        <text selectable={false} fg={theme.text}>
          {truncateMiddle(`${commit.sha.slice(0, 7)} ${commit.subject}`, width - 4)}
        </text>
        <text selectable={false} fg={theme.textMuted}>{truncateMiddle(effect, width - 4)}</text>
        <box flexDirection="row" gap={2}>
          <text
            selectable={false}
            fg={theme.warning}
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
