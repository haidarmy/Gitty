import type { InputRenderable } from "@opentui/core"
import type { RefObject } from "react"
import type { Theme } from "../../theme"

export interface CommitBoxProps {
  theme: Theme
  commitMessage: string
  commitFocused: boolean
  stagedCount: number
  inputRef: RefObject<InputRenderable | null>
  onCommitMessageChange?: (msg: string) => void
  onCommitSubmit?: () => void
  onFocusCommit?: () => void
}

export function CommitBox({
  theme,
  commitMessage,
  commitFocused,
  stagedCount,
  inputRef,
  onCommitMessageChange,
  onCommitSubmit,
  onFocusCommit,
}: CommitBoxProps) {
  return (
    <box
      flexShrink={0}
      flexDirection="column"
      paddingLeft={1}
      paddingRight={1}
      paddingBottom={0}
      border={["bottom"]}
      borderStyle="single"
      borderColor={theme.borderSubtle}
      backgroundColor={theme.backgroundPanel}
    >
      <box
        height={3}
        flexShrink={0}
        flexDirection="row"
        alignItems="center"
        paddingLeft={1}
        paddingRight={1}
        border={true}
        borderStyle="rounded"
        borderColor={commitFocused ? theme.primary : theme.border}
        backgroundColor={theme.backgroundPanel}
        onMouseDown={(event) => {
          event.stopPropagation()
          onFocusCommit?.()
        }}
      >
        <input
          ref={inputRef}
          value={commitMessage}
          placeholder="Message (Enter to commit)"
          focused={commitFocused}
          onInput={(val) => onCommitMessageChange?.(val)}
          onSubmit={() => onCommitSubmit?.()}
          backgroundColor={theme.backgroundPanel}
          focusedBackgroundColor={theme.backgroundPanel}
          textColor={theme.text}
          cursorColor={theme.primary}
          flexGrow={1}
        />
      </box>
      <box
        width="100%"
        height={3}
        flexShrink={0}
        flexDirection="row"
        justifyContent="center"
        alignItems="center"
        border={true}
        borderStyle="rounded"
        borderColor={stagedCount > 0 ? theme.primary : theme.borderSubtle}
        backgroundColor={theme.backgroundPanel}
        onMouseDown={(event) => {
          event.stopPropagation()
          onCommitSubmit?.()
        }}
      >
        <text selectable={false} fg={stagedCount > 0 ? theme.primary : theme.textMuted}>
          <b>✓ Commit{stagedCount > 0 ? ` (${stagedCount} staged)` : ""}</b>
        </text>
      </box>
    </box>
  )
}
