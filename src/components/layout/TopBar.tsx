import type { DiffSource, MergeState } from "../../git/types"
import type { Theme, ThemeMode } from "../../theme"

export interface TopBarProps {
  theme: Theme
  repoName: string
  branch: string
  source: DiffSource
  loadingFiles: boolean
  stats: { files: number; additions: number; deletions: number }
  mergeState?: MergeState
  conflictCount?: number
  workspaceRepoCount: number
  isSubmodule: boolean
  themeName: string
  themeMode: ThemeMode
  onOpenRepoPicker: () => void
  onOpenThemePicker: () => void
  onToggleThemeMode: () => void
}

const MERGE_KIND_LABEL: Record<MergeState["kind"], string> = {
  merge: "MERGING",
  rebase: "REBASING",
  "cherry-pick": "CHERRY-PICKING",
  revert: "REVERTING",
}

export function TopBar({
  theme,
  repoName,
  branch,
  source,
  loadingFiles,
  stats,
  mergeState,
  conflictCount = 0,
  workspaceRepoCount,
  isSubmodule,
  themeName,
  themeMode,
  onOpenRepoPicker,
  onOpenThemePicker,
  onToggleThemeMode,
}: TopBarProps) {
  return (
    <box
      height={1}
      flexShrink={0}
      flexDirection="row"
      justifyContent="space-between"
      paddingLeft={1}
      paddingRight={1}
      backgroundColor={theme.backgroundPanel}
    >
      <box flexDirection="row" gap={1}>
        <text selectable={false} fg={theme.primary}>
          <b>Gitty</b>
        </text>
        <text selectable={false} fg={theme.text} onMouseDown={onOpenRepoPicker}>
          {repoName}
          {workspaceRepoCount > 1 ? " ▾" : ""}
        </text>
        {isSubmodule ? <text selectable={false} fg={theme.accent}>[submodule]</text> : null}
        <text selectable={false} fg={theme.secondary}>⎇ {branch}</text>
        {source.mode === "working" && mergeState ? (
          <text selectable={false} fg={theme.error}>
            <b>
              [{MERGE_KIND_LABEL[mergeState.kind]}: {mergeState.incomingLabel}]
            </b>
          </text>
        ) : (
          <text selectable={false} fg={source.mode === "working" ? theme.success : theme.accent}>
            [{source.mode === "working" ? "working" : source.label}]
          </text>
        )}
        {loadingFiles ? (
          <text selectable={false} fg={theme.textMuted}>syncing…</text>
        ) : (
          <text selectable={false}>
            <span fg={theme.textMuted}>{stats.files} files </span>
            <span fg={theme.diffAdded}>+{stats.additions}</span>{" "}
            <span fg={theme.diffRemoved}>-{stats.deletions}</span>
            {conflictCount > 0 ? (
              <span fg={theme.error}>
                {" "}
                ({conflictCount} conflict{conflictCount === 1 ? "" : "s"})
              </span>
            ) : null}
          </text>
        )}
      </box>

      <box flexDirection="row" gap={1}>
        <text selectable={false} fg={theme.primary} onMouseDown={onOpenThemePicker}>
          [{themeName}]
        </text>
        <text selectable={false} fg={theme.accent} onMouseDown={onToggleThemeMode}>
          [{themeMode}]
        </text>
      </box>
    </box>
  )
}
