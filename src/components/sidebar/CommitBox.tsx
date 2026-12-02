import type { InputRenderable } from "@opentui/core"
import type { RefObject } from "react"
import type { Theme } from "../../theme"
import { ACCENT_BORDER_CHARS } from "../ui/accentBar"
import { TextButton } from "../ui/TextButton"

export interface CommitBoxProps {
  theme: Theme
  /** Short terminal: leave out blank rows. */
  compact: boolean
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
  compact,
  commitMessage,
  commitFocused,
  stagedCount,
  inputRef,
  onCommitMessageChange,
  onCommitSubmit,
  onFocusCommit,
}: CommitBoxProps) {
  const ready = stagedCount > 0
  return (
    <box
      height={compact ? 2 : 4}
      flexShrink={0}
      flexDirection="column"
      justifyContent="center"
      marginBottom={compact ? 0 : 1}
      paddingLeft={1}
      paddingRight={2}
      border={["left"]}
      customBorderChars={ACCENT_BORDER_CHARS}
      borderColor={commitFocused ? theme.primary : theme.borderSubtle}
      backgroundColor={theme.backgroundElement}
      onMouseDown={(event) => {
        event.stopPropagation()
        onFocusCommit?.()
      }}
    >
      <input
        ref={inputRef}
        value={commitMessage}
        placeholder="Commit message"
        focused={commitFocused}
        onInput={(val) => onCommitMessageChange?.(val)}
        onSubmit={() => onCommitSubmit?.()}
        backgroundColor={theme.backgroundElement}
        focusedBackgroundColor={theme.backgroundElement}
        textColor={theme.text}
        cursorColor={theme.primary}
      />
      <box
        height={1}
        flexShrink={0}
        onMouseDown={(event) => {
          event.stopPropagation()
          onCommitSubmit?.()
        }}
      >
        <TextButton theme={theme} fg={ready ? theme.primary : theme.textMuted} bold={ready}>
          {ready ? `Commit ${stagedCount} staged` : "Commit"}
        </TextButton>
      </box>
    </box>
  )
}
