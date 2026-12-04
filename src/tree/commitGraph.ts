import type { GitCommitGraphItem, GitFileEntry } from "../git/types"
import { buildFileTreeNodes } from "./rows"
import type { ActionMenuItem, GraphRow } from "./types"

export type CommitGraphAction = "checkout" | "cherry-pick" | "compare-working" | "copy-hash" | "copy-message"
export type CommitGraphLayout = "sidebar" | "modal"

export type CommitGraphActionItem = ActionMenuItem<CommitGraphAction>

export const COMMIT_GRAPH_ACTIONS: readonly CommitGraphActionItem[] = [
  { id: "checkout", label: "Checkout (detached)", shortcut: "d", icon: "⤳", group: 0 },
  { id: "cherry-pick", label: "Cherry pick", shortcut: "p", icon: "⊕", group: 0 },
  { id: "compare-working", label: "Compare with working tree", shortcut: "w", icon: "⇄", group: 1 },
  { id: "copy-hash", label: "Copy commit hash", shortcut: "h", icon: "⧉", group: 2 },
  { id: "copy-message", label: "Copy commit message", shortcut: "m", icon: "⧉", group: 2 },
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

const CONTINUES: Record<string, string> = { "│": "│", "┤": "│", "├": "│", "╮": "│", "╭": "│", "┼": "│", "┬": "│" }

/** The lanes that run on below a commit's row, for the file rows drawn under it. */
export function continuingLanes(commit: Pick<GitCommitGraphItem, "graph" | "graphColors" | "parents">): {
  text: string
  colors: number[]
} {
  const chars = [...commit.graph].map((char, index) => {
    if (index % 2 === 1) return " "
    if (char === "●" || char === "◉") return commit.parents.length > 0 ? "│" : " "
    return CONTINUES[char] ?? " "
  })
  return { text: chars.join("").trimEnd(), colors: commit.graphColors }
}

export function buildGraphRows(
  commits: readonly GitCommitGraphItem[],
  opts: {
    expanded: ReadonlySet<string>
    filesBySha: Readonly<Record<string, readonly GitFileEntry[]>>
    loading: ReadonlySet<string>
    collapsedDirs: ReadonlySet<string>
  },
): GraphRow[] {
  const rows: GraphRow[] = []
  for (const commit of commits) {
    const id = `commit:${commit.sha}`
    const files = opts.filesBySha[commit.sha]
    const expanded = opts.expanded.has(commit.sha)
    const loading = opts.loading.has(commit.sha)
    rows.push({ kind: "commit", id, commit, expanded, loading })
    if (!expanded) continue

    if (!files) {
      rows.push({ kind: "status", id: `commit-status:${commit.sha}`, commit, text: "Loading files…", parentId: id })
    } else if (files.length === 0) {
      rows.push({ kind: "status", id: `commit-status:${commit.sha}`, commit, text: "No changed files", parentId: id })
    } else {
      for (const node of buildFileTreeNodes(files, (dirPath) => opts.collapsedDirs.has(`${commit.sha}:${dirPath}`))) {
        const parentId = node.parentDirPath ? `commit-dir:${commit.sha}:${node.parentDirPath}` : id
        rows.push(
          node.kind === "dir"
            ? {
                kind: "dir",
                id: `commit-dir:${commit.sha}:${node.dirPath}`,
                commit,
                dirPath: node.dirPath,
                name: node.name,
                depth: node.depth + 1,
                collapsed: node.collapsed,
                parentId,
              }
            : {
                kind: "file",
                id: `commit-file:${commit.sha}:${node.entry.id}`,
                commit,
                entry: node.entry,
                depth: node.depth + 1,
                displayName: node.displayName,
                parentId,
              },
        )
      }
    }
  }
  return rows
}
