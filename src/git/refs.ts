import { execGit } from "./exec"
import type { GitRefItem } from "./types"

export async function loadRefs(root: string): Promise<GitRefItem[]> {
  const [branchesRes, commitsRes] = await Promise.all([
    execGit(
      root,
      [
        "for-each-ref",
        "--sort=-committerdate",
        "--count=40",
        "--format=%(refname:short)\t%(objectname:short)\t%(subject)",
        "refs/heads",
        "refs/remotes",
      ],
      { allowExitCodes: [0, 128] },
    ),
    execGit(root, ["log", "-n", "30", "--format=%h\t%s\t%cr"], { allowExitCodes: [0, 128] }),
  ])

  const items: GitRefItem[] = []

  if (branchesRes.exitCode === 0 && branchesRes.stdout.trim()) {
    for (const line of branchesRes.stdout.trim().split("\n")) {
      const [name, sha, subject] = line.split("\t")
      if (!name || name.endsWith("/HEAD")) continue
      items.push({
        ref: name,
        range: `${name}...HEAD`,
        label: name,
        kind: "branch",
        detail: `${sha ?? ""} ${subject ?? ""}`.trim(),
      })
    }
  }

  if (commitsRes.exitCode === 0 && commitsRes.stdout.trim()) {
    for (const line of commitsRes.stdout.trim().split("\n")) {
      const [sha, subject, relTime] = line.split("\t")
      if (!sha) continue
      items.push({
        ref: sha,
        range: `${sha}~1..${sha}`,
        label: `${sha} ${subject ?? ""}`.trim(),
        kind: "commit",
        detail: relTime ?? "",
      })
    }
  }

  return items
}
