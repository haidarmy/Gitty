import type { GitCommitGraphItem } from "../git/types"

export type CommitGraphAction = "checkout" | "cherry-pick" | "compare-working" | "copy-hash" | "copy-message"
export type CommitGraphLayout = "sidebar" | "modal"

export interface CommitGraphActionItem {
  id: CommitGraphAction
  label: string
  shortcut: string
}

export const COMMIT_GRAPH_ACTIONS: readonly CommitGraphActionItem[] = [
  { id: "checkout", label: "Checkout (Detached)", shortcut: "d" },
  { id: "cherry-pick", label: "Cherry Pick", shortcut: "p" },
  { id: "compare-working", label: "Compare with Working Tree", shortcut: "w" },
  { id: "copy-hash", label: "Copy Commit Hash", shortcut: "h" },
  { id: "copy-message", label: "Copy Commit Message", shortcut: "m" },
]

/** Actions that move HEAD or create commits; they only run from the confirm modal. */
export function needsConfirmation(action: CommitGraphAction): action is "checkout" | "cherry-pick" {
  return action === "checkout" || action === "cherry-pick"
}

export function resolveCommitGraphLayout(value: unknown): CommitGraphLayout {
  return value === "modal" ? "modal" : "sidebar"
}

export function filterCommits(commits: readonly GitCommitGraphItem[], query: string): GitCommitGraphItem[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return [...commits]
  return commits.filter((commit) =>
    [commit.sha, commit.subject, commit.author, commit.relativeDate, ...commit.decorations].some((value) =>
      value.toLowerCase().includes(needle),
    ),
  )
}

export interface GraphSpan {
  text: string
  /** Lane color slot, or -1 for plain text. */
  color: number
}

/** Clips a graph row to `width` columns and groups neighbouring characters of the same color. */
export function graphSpans(text: string, colors: readonly number[], width: number): GraphSpan[] {
  const spans: GraphSpan[] = []
  ;[...text.slice(0, width).padEnd(width)].forEach((char, index) => {
    const color = char === " " ? -1 : (colors[index] ?? -1)
    const last = spans[spans.length - 1]
    if (last && last.color === color) last.text += char
    else spans.push({ text: char, color })
  })
  return spans
}

/** The commit's own node and its lane color, for lists where the lanes can't line up (search results). */
export function graphNode(commit: Pick<GitCommitGraphItem, "graph" | "graphColors">): { text: string; color: number } {
  const index = [...commit.graph].findIndex((char) => char === "●" || char === "◉")
  return index < 0 ? { text: "●", color: -1 } : { text: commit.graph[index]!, color: commit.graphColors[index] ?? -1 }
}

export function stepCommit(
  commits: readonly GitCommitGraphItem[],
  selectedSha: string | undefined,
  delta: number,
): GitCommitGraphItem | undefined {
  if (commits.length === 0) return undefined
  const index = commits.findIndex((commit) => commit.sha === selectedSha)
  if (index < 0) return commits[0]
  return commits[Math.max(0, Math.min(commits.length - 1, index + delta))]
}
