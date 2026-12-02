import { execGit } from "./exec"
import { layoutGraph } from "../tree/graphLayout"
import type { GitCommitGraphItem } from "./types"

export async function loadCommitGraph(
  root: string,
  skip: number,
  pageSize = 100,
): Promise<{ commits: GitCommitGraphItem[]; hasMore: boolean }> {
  const result = await execGit(root, [
    "log",
    "--all",
    "--topo-order",
    "--decorate=short",
    "--date=relative",
    "--format=%H%x00%P%x00%an%x00%ad%x00%s%x00%D",
    `--skip=${skip}`,
    `--max-count=${pageSize + 1}`,
  ], { allowExitCodes: [0, 128] })
  if (result.exitCode !== 0) {
    if (/^fatal: your current branch .+ does not have any commits yet\n?$/.test(result.stderr)) {
      return { commits: [], hasMore: false }
    }
    throw new Error(result.stderr.trim() || `git log failed (${result.exitCode})`)
  }
  const { stdout } = result
  const commits: GitCommitGraphItem[] = []

  for (const line of stdout.split("\n")) {
    const fields = line.split("\0")
    if (fields.length < 6 || !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(fields[0]!)) continue
    const [sha, parents, author, relativeDate, subject, rawDecorations] = fields as [string, ...string[]]
    commits.push({
      sha,
      parents: parents.trim() ? parents.trim().split(/\s+/) : [],
      author,
      relativeDate,
      subject,
      decorations: rawDecorations ? rawDecorations.split(", ") : [],
      graph: "",
      graphColors: [],
    })
  }

  const page = commits.slice(0, pageSize)
  layoutGraph(page).forEach((row, index) => {
    page[index]!.graph = row.text
    page[index]!.graphColors = row.colors
  })
  return { commits: page, hasMore: commits.length > pageSize }
}

export async function loadCommitMessage(root: string, sha: string): Promise<string> {
  validateSha(sha)
  const { stdout } = await execGit(root, ["show", "-s", "--format=%B", sha])
  return stdout.replace(/[\r\n]+$/, "")
}

export async function checkoutCommit(root: string, sha: string): Promise<void> {
  validateSha(sha)
  await execGit(root, ["checkout", "--detach", sha], { readonly: false })
}

export async function cherryPickCommit(root: string, sha: string): Promise<void> {
  validateSha(sha)
  await execGit(root, ["cherry-pick", sha], { readonly: false })
}

function validateSha(sha: string): void {
  if (!/^(?:[0-9a-fA-F]{40}|[0-9a-fA-F]{64})$/.test(sha)) {
    throw new Error(`Invalid commit SHA: ${sha}`)
  }
}
