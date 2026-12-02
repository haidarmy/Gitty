import type { GitFileEntry, PatchResult } from "../../git/types"
import type { Theme } from "../../theme"

export interface DiffMessageInput {
  entry: GitFileEntry | undefined
  patch: PatchResult | undefined
  loading: boolean
  error: string | undefined
  theme: Theme
}

/** What to show instead of a diff, or null when there is one. */
export function diffMessage({ entry, patch, loading, error, theme }: DiffMessageInput): { text: string; color: string } | null {
  if (!entry) return { text: "No changes to display (press c to compare a branch or commit)", color: theme.textMuted }
  if (loading && !patch) return { text: `Loading diff for ${entry.path}…`, color: theme.textMuted }
  if (error) return { text: `Failed to load diff: ${error}`, color: theme.error }
  if (entry.binary || patch?.binary) return { text: `Binary file changed (${entry.path})`, color: theme.warning }
  if (!patch || patch.empty) return { text: `No textual diff for ${entry.path}`, color: theme.textMuted }
  return null
}

export interface DiffMessageProps {
  text: string
  color: string
}

export function DiffMessage({ text, color }: DiffMessageProps) {
  return (
    <box flexGrow={1} justifyContent="center" alignItems="center" padding={2}>
      <text fg={color}>{text}</text>
    </box>
  )
}
