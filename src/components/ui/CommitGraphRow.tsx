import type { GitCommitGraphItem } from "../../git/types"
import type { Theme } from "../../theme"
import { graphNode, graphSpans } from "../../tree/commitGraph"
import { truncateEnd } from "../../tree/text"

export interface CommitGraphRowProps {
  commit: GitCommitGraphItem
  width: number
  /** Selected row on a primary-colored background: every column uses the panel color. */
  inverted: boolean
  /** Search results: lanes can't line up when rows are missing, so show only the commit's own node. */
  flat?: boolean
  /** Narrow sidebar: leaves out author and date. */
  compact?: boolean
  theme: Theme
}

/** Lane color slots, folded onto theme tokens so every theme stays readable. */
export function laneColor(theme: Theme, slot: number): string {
  if (slot < 0) return theme.secondary
  const palette = [
    theme.info, theme.warning, theme.accent, theme.success, theme.secondary, theme.error, theme.primary, theme.syntaxKeyword,
  ]
  return palette[slot % palette.length]!
}

/** "HEAD -> main" and "tag: v1" read as the plain names VS Code shows on its badges. */
export function refLabel(commit: GitCommitGraphItem): string {
  return commit.decorations.map((ref) => ref.replace(/^HEAD -> /, "").replace(/^tag: /, "")).join(" ")
}

export function CommitGraphRow({ commit, width, inverted, flat = false, compact = false, theme }: CommitGraphRowProps) {
  const node = graphNode(commit)
  const graph = flat ? { text: node.text, colors: [node.color] } : { text: commit.graph, colors: commit.graphColors }
  // Like VS Code the subject follows the row's own lanes; very wide graphs are clipped.
  const lanes = Math.max(1, Math.min(graph.text.length, Math.floor(width * 0.4)))
  const refs = refLabel(commit)
  const rest = Math.max(0, width - lanes - 1)
  const metaWidth = compact ? 0 : Math.min(24, Math.max(0, rest - 36))
  const room = rest - (metaWidth ? metaWidth + 1 : 0)
  // Badges get what the subject leaves, but never less than a third of the row.
  const refsWanted = Math.min(refs.length, Math.max(room - commit.subject.length - 1, Math.floor(room * 0.35)))
  const refsWidth = refs && refsWanted >= 4 ? refsWanted : 0
  const subjectWidth = Math.max(0, room - (refsWidth ? refsWidth + 1 : 0))
  const color = (token: string) => (inverted ? theme.backgroundPanel : token)

  return (
    <text selectable={false} wrapMode="none" fg={color(theme.text)}>
      {graphSpans(graph.text, graph.colors, lanes).map((span, index) => (
        <span key={index} fg={color(laneColor(theme, span.color))}>{span.text}</span>
      ))}
      {" "}
      {truncateEnd(commit.subject, subjectWidth).padEnd(subjectWidth)}
      {refsWidth ? (
        <span fg={color(laneColor(theme, node.color))}>{` ${truncateEnd(refs, refsWidth).padStart(refsWidth)}`}</span>
      ) : (
        ""
      )}
      {metaWidth ? (
        <span fg={color(theme.textMuted)}>
          {` ${truncateEnd(`${commit.author} · ${commit.relativeDate}`, metaWidth).padStart(metaWidth)}`}
        </span>
      ) : (
        ""
      )}
    </text>
  )
}
