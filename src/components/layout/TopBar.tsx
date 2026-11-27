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
  effectiveDiffView: "split" | "unified"
  themeName: string
  themeMode: ThemeMode
  onOpenRepoPicker: () => void
  onToggleDiffView: () => void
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
  effectiveDiffView,
  themeName,
  themeMode,
  onOpenRepoPicker,
  onToggleDiffView,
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
        <text fg={theme.primary}>
          <b>Gitty</b>
        </text>
        <text fg={theme.text} onMouseDown={onOpenRepoPicker}>
          {repoName}
          {workspaceRepoCount > 1 ? " ▾" : ""}
        </text>
        {isSubmodule ? <text fg={theme.accent}>[submodule]</text> : null}
        <text fg={theme.secondary}>⎇ {branch}</text>
        <text fg={source.mode === "working" ? theme.success : theme.accent}>
          [{source.mode === "working" ? "working" : source.label}]
        </text>
        {loadingFiles ? (
          <text fg={theme.textMuted}>syncing…</text>
        ) : (
          <text>
            <span fg={theme.textMuted}>{stats.files} files </span>
            <span fg={theme.diffAdded}>+{stats.additions}</span>{" "}
            <span fg={theme.diffRemoved}>-{stats.deletions}</span>
          </text>
        )}
      </box>

      <box flexDirection="row" gap={1}>
        <text fg={theme.textMuted} onMouseDown={onToggleDiffView}>
          [{effectiveDiffView}]
        </text>
        <text fg={theme.primary} onMouseDown={onOpenThemePicker}>
          [{themeName}]
        </text>
        <text fg={theme.accent} onMouseDown={onToggleThemeMode}>
          [{themeMode}]
        </text>
      </box>
    </box>
  )
}
