import type { DiffSource, MergeState } from "../../git/types"
import type { FocusPane } from "../../keyboard/types"
import type { Theme } from "../../theme"
import { fitStatusBar, STATUS_GAP } from "../../tree/statusBar"
import { truncateEnd } from "../../tree/text"
import { labelIcon } from "../../uiIcons"
import { TextButton } from "../ui/TextButton"
import { footerHints, StatusHints } from "./StatusHints"

export interface FooterProps {
  theme: Theme
  termWidth: number
  /** Rows of the bar; the last one holds the text. */
  height: number
  repoName: string
  branch: string
  nerdIcons: boolean
  source: DiffSource
  /** Totals, shown here only while the sidebar that normally holds them is hidden. */
  stats: { files: number; additions: number; deletions: number } | null
  mergeState?: MergeState
  conflictCount: number
  hasMultipleRepos: boolean
  toast: { text: string; kind: "info" | "error" } | null
  /** What the icon under the pointer does; takes the room of the key hints. */
  hoverHint?: string
  focusPane: FocusPane
  onOpenRepoPicker: () => void
  onOpenBranchPicker: () => void
  onOpenCommandPalette: () => void
  onOpenStashPicker: () => void
  sidebarVisible: boolean
  onToggleSidebar: () => void
  onToggleCommitGraph: () => void
  onQuitStashMode: () => void
  onExit: () => void
}

const MERGE_KIND_LABEL: Record<MergeState["kind"], string> = {
  merge: "merging",
  rebase: "rebasing",
  "cherry-pick": "cherry-picking",
  revert: "reverting",
}

export function Footer(props: FooterProps) {
  const { theme, termWidth, height, source, stats, mergeState, conflictCount, toast, focusPane } = props
  const merging = source.mode === "working" ? mergeState : undefined
  const state = merging ? `${MERGE_KIND_LABEL[merging.kind]} ${merging.incomingLabel}` : ""
  const conflicts = conflictCount > 0 ? `${conflictCount} conflict${conflictCount === 1 ? "" : "s"}` : ""
  const totals = stats ? [`${stats.files} files`, `+${stats.additions}`, `-${stats.deletions}`] : []
  const fixed = [conflicts, ...totals].filter((part) => part !== "")
  const hints = footerHints({
    sourceMode: source.mode,
    focusedPanel: focusPane === "history" || focusPane === "stashes" ? focusPane : null,
    onOpenCommandPalette: props.onOpenCommandPalette,
    onOpenStashPicker: props.onOpenStashPicker,
    sidebarVisible: props.sidebarVisible,
    onToggleSidebar: props.onToggleSidebar,
    onToggleCommitGraph: props.onToggleCommitGraph,
    onQuitStashMode: props.onQuitStashMode,
    onExit: props.onExit,
  })
  const barWidth = Math.max(10, termWidth - 4)
  const fit = fitStatusBar({
    width: barWidth,
    repo: props.repoName + (props.hasMultipleRepos ? " ▾" : ""),
    branch: labelIcon("branch", props.nerdIcons) + props.branch,
    state,
    fixedWidth: fixed.reduce((sum, part) => sum + part.length + STATUS_GAP, 0),
    hints,
  })
  // A message takes the room of the hints and the theme, and at least half the bar.
  const toastWidth = Math.floor(barWidth / 2)

  return (
    <box
      height={height}
      flexShrink={0}
      flexDirection="row"
      alignItems="flex-end"
      justifyContent="space-between"
      gap={STATUS_GAP}
      paddingLeft={2}
      paddingRight={2}
      backgroundColor={theme.background}
    >
      <box flexDirection="row" flexShrink={1} overflow="hidden" height={1} gap={STATUS_GAP}>
        {fit.repo ? (
          <TextButton theme={theme} fg={theme.text} onPress={props.onOpenRepoPicker}>{fit.repo}</TextButton>
        ) : null}
        {fit.branch ? <TextButton theme={theme} onPress={props.onOpenBranchPicker}>{fit.branch}</TextButton> : null}
        {fit.state ? (
          <text selectable={false} flexShrink={0} wrapMode="none" fg={merging ? theme.error : theme.text}>
            {fit.state}
          </text>
        ) : null}
        {conflicts ? <text selectable={false} flexShrink={0} fg={theme.error}>{conflicts}</text> : null}
        {totals.map((part, index) => (
          <text
            key={part}
            selectable={false}
            flexShrink={0}
            fg={index === 1 ? theme.diffAdded : index === 2 ? theme.diffRemoved : theme.textMuted}
          >
            {part}
          </text>
        ))}
      </box>

      {!toast && props.hoverHint ? (
        <text selectable={false} flexShrink={0} wrapMode="none" fg={theme.text}>{truncateEnd(props.hoverHint, toastWidth)}</text>
      ) : toast ? (
        <text selectable={false} flexShrink={0} wrapMode="none" fg={toast.kind === "error" ? theme.error : theme.info}>
          {truncateEnd(toast.text, toastWidth)}
        </text>
      ) : (
        <box flexDirection="row" flexShrink={0} height={1} gap={STATUS_GAP}>
          <StatusHints theme={theme} hints={hints.slice(0, fit.hintCount)} />
        </box>
      )}
    </box>
  )
}
