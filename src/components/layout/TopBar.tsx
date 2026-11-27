import type { DiffSource } from "../../git/types"
import type { Theme, ThemeMode } from "../../theme"

export interface TopBarProps {
  theme: Theme
  repoName: string
  branch: string
  source: DiffSource
  loadingFiles: boolean
  stats: { files: number; additions: number; deletions: number }
  workspaceRepoCount: number
  isSubmodule: boolean
  themeName: string
  themeMode: ThemeMode
  onOpenRepoPicker: () => void
  onOpenThemePicker: () => void
  onToggleThemeMode: () => void
}

export function TopBar({
  theme,
  repoName,
  branch,
  source,
  loadingFiles,
  stats,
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
        <text selectable={false} fg={source.mode === "working" ? theme.success : theme.accent}>
          [{source.mode === "working" ? "working" : source.label}]
        </text>
        {loadingFiles ? (
          <text selectable={false} fg={theme.textMuted}>syncing…</text>
        ) : (
          <text selectable={false}>
            <span fg={theme.textMuted}>{stats.files} files </span>
            <span fg={theme.diffAdded}>+{stats.additions}</span>{" "}
            <span fg={theme.diffRemoved}>-{stats.deletions}</span>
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
