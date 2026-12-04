import type { KeyBinding, TextareaRenderable } from "@opentui/core"
import { useEffect, useState, type RefObject } from "react"
import type { Theme } from "../../theme"
import { followCursorOffset } from "../../tree/viewport"
import { ACCENT_BORDER_CHARS } from "../ui/accentBar"
import { TextButton } from "../ui/TextButton"
import { actionIcon } from "../../uiIcons"

/** Rows the message may grow to before it scrolls. */
const MAX_MESSAGE_ROWS = 6

/** Enter commits; Shift+Enter (or Ctrl+J where the terminal can't tell them apart) adds a line. */
const COMMIT_KEY_BINDINGS: KeyBinding[] = [
  { name: "return", action: "submit" },
  { name: "kpenter", action: "submit" },
  { name: "return", shift: true, action: "newline" },
  { name: "linefeed", action: "newline" },
]

export interface CommitBoxProps {
  theme: Theme
  nerdIcons: boolean
  /** Sidebar columns; a resize re-wraps the message. */
  width: number
  /** Short terminal: leave out blank rows. */
  compact: boolean
  commitMessage: string
  commitFocused: boolean
  stagedCount: number
  inputRef: RefObject<TextareaRenderable | null>
  onCommitMessageChange?: (msg: string) => void
  /** Gets the textarea's own text, which can be ahead of `commitMessage` while typing. */
  onCommitSubmit?: (message: string) => void
  onFocusCommit?: () => void
}

export function CommitBox({
  theme,
  nerdIcons,
  width,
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
  const [rows, setRows] = useState(1)

  // The textarea owns its text. The parent's copy trails it while typing, and writing it back
  // moves the cursor, so the only write is the clear after a commit or a repo switch. Focus is
  // read but not a dependency: blurring alone must not clear a message the parent hasn't caught up on.
  useEffect(() => {
    const area = inputRef.current
    if (commitMessage === "" && !commitFocused && area && area.plainText !== "") area.setText("")
  }, [commitMessage, inputRef])

  // Wrapped rows are known only after the next layout, so read them once it has run.
  useEffect(() => {
    const timer = setTimeout(() => {
      const count = Math.min(MAX_MESSAGE_ROWS, Math.max(1, inputRef.current?.editorView.getTotalVirtualLineCount() ?? 1))
      setRows(count)
    }, 0)
    return () => clearTimeout(timer)
  }, [commitMessage, inputRef, width])

  // The textarea scrolls while it is still its old height, then keeps that offset once it grows,
  // which hides the first rows and draws the cursor below the box. Re-fit it after each layout.
  useEffect(() => {
    const timer = setTimeout(() => {
      const area = inputRef.current
      if (!area) return
      const view = area.editorView
      const viewport = view.getViewport()
      const cursorRow = viewport.offsetY + area.visualCursor.visualRow
      const top = followCursorOffset(viewport.offsetY, cursorRow, view.getTotalVirtualLineCount(), viewport.height)
      if (top === viewport.offsetY) return
      view.setViewport(viewport.offsetX, top, viewport.width, viewport.height, false)
      area.requestRender()
    }, 0)
    return () => clearTimeout(timer)
  }, [rows, commitMessage, inputRef])

  return (
    <box
      height={rows + (compact ? 1 : 4)}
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
      <textarea
        ref={inputRef}
        height={rows}
        flexShrink={0}
        initialValue={commitMessage}
        placeholder="Commit message"
        focused={commitFocused}
        wrapMode="word"
        keyBindings={COMMIT_KEY_BINDINGS}
        onContentChange={() => {
          const area = inputRef.current
          if (area) onCommitMessageChange?.(area.plainText)
        }}
        onSubmit={() => onCommitSubmit?.(inputRef.current?.plainText ?? commitMessage)}
        backgroundColor={theme.backgroundElement}
        focusedBackgroundColor={theme.backgroundElement}
        textColor={theme.text}
        focusedTextColor={theme.text}
        placeholderColor={theme.textMuted}
        cursorColor={theme.primary}
      />
      <box
        height={1}
        flexShrink={0}
        marginTop={compact ? 0 : 1}
        onMouseDown={(event) => {
          event.stopPropagation()
          onCommitSubmit?.(inputRef.current?.plainText ?? commitMessage)
        }}
      >
        <TextButton theme={theme} fg={ready ? theme.primary : theme.textMuted} bold={ready}>
          {ready ? `Commit ${stagedCount} ${stagedCount === 1 ? "file" : "files"} ` : "Nothing staged "}
          {actionIcon("↵", nerdIcons)}
        </TextButton>
      </box>
    </box>
  )
}
