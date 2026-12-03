import { execGit } from "./exec"
import type { GitBranchItem } from "./types"

export async function loadBranches(root: string): Promise<GitBranchItem[]> {
  const res = await execGit(
    root,
    [
      "for-each-ref",
      "--sort=-committerdate",
      "--format=%(refname)\t%(refname:short)\t%(HEAD)\t%(objectname:short)\t%(subject)\t%(committerdate:relative)",
      "refs/heads",
      "refs/remotes",
    ],
    { allowExitCodes: [0, 128] },
  )
  if (res.exitCode !== 0 || !res.stdout.trim()) return []

  const local: GitBranchItem[] = []
  const remote: GitBranchItem[] = []
  for (const line of res.stdout.trim().split("\n")) {
    const [full, name, head, sha, subject, when] = line.split("\t")
    if (!full || !name || name.endsWith("/HEAD")) continue
    const isRemote = full.startsWith("refs/remotes/")
    const item: GitBranchItem = {
      name,
      remote: isRemote,
      current: head === "*",
      detail: [sha, subject].filter(Boolean).join(" ") + (when ? `  ${when}` : ""),
    }
    ;(isRemote ? remote : local).push(item)
  }
  const localNames = new Set(local.map((b) => b.name))
  const remoteOnly = remote.filter((b) => !localNames.has(b.name.slice(b.name.indexOf("/") + 1)))
  return [...local.filter((b) => b.current), ...local.filter((b) => !b.current), ...remoteOnly]
}

async function assertBranchName(root: string, name: string): Promise<void> {
  if (!name || name.startsWith("-")) throw new Error(`Invalid branch name: ${name}`)
  const res = await execGit(root, ["check-ref-format", "--branch", name], { allowExitCodes: [0, 1, 128] })
  if (res.exitCode !== 0) throw new Error(`Invalid branch name: ${name}`)
}

export async function switchBranch(root: string, name: string, remote: boolean): Promise<void> {
  if (remote) {
    // `origin/feat` → track it as a local `feat`
    const slash = name.indexOf("/")
    if (slash < 1) throw new Error(`Invalid branch name: ${name}`)
    await assertBranchName(root, name.slice(slash + 1))
    await execGit(root, ["checkout", "--track", name], { readonly: false })
    return
  }
  await assertBranchName(root, name)
  await execGit(root, ["checkout", name, "--"], { readonly: false })
}
