import { truncateMiddle } from "../tree/text"
import { execGit } from "./exec"
import { parseNameStatusZ, parseNumstatZ } from "./status"
import type { DiffSource, GitFileEntry, GitStashItem } from "./types"

export function formatStashLabel(stash: Pick<GitStashItem, "ref" | "message">): string {
  return `${stash.ref}: ${truncateMiddle(stash.message, 28)}`
}

export function stashSource(stash: Pick<GitStashItem, "ref" | "oid" | "message">): Extract<DiffSource, { mode: "stash" }> {
  return { mode: "stash", ref: stash.ref, oid: stash.oid, label: formatStashLabel(stash) }
}

export async function loadStashes(root: string): Promise<GitStashItem[]> {
  const res = await execGit(root, ["stash", "list", "--format=%gd%x09%H%x09%gs%x09%cr"], {
    allowExitCodes: [0, 128],
  })
  if (res.exitCode !== 0 || !res.stdout.trim()) return []

  const items: GitStashItem[] = []
  const lines = res.stdout.trimEnd().split("\n")
  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx]
    if (!line) continue
    const parts = line.split("\t")
    const ref = parts[0] ?? ""
    const oid = parts[1] ?? ""
    if (!ref || !oid) continue
    const relTime = parts.length >= 4 ? (parts[parts.length - 1] ?? "") : ""
    const message = parts.slice(2, parts.length >= 4 ? -1 : undefined).join("\t")
    const m = /^stash@\{(\d+)\}$/.exec(ref)
    const index = m ? Number.parseInt(m[1]!, 10) : idx
    items.push({ index, ref, oid, message, relTime })
  }
  return items
}

export async function loadStashFiles(
  root: string,
  source: Extract<DiffSource, { mode: "stash" }>,
): Promise<GitFileEntry[]> {
  const [untrackedCheck, trackedNameRes, trackedNumRes] = await Promise.all([
    execGit(root, ["rev-parse", "--verify", "--quiet", `${source.oid}^3`], {
      allowExitCodes: [0, 1, 128],
    }),
    execGit(root, ["diff", "-M", "--name-status", "-z", `${source.oid}^1`, source.oid], {
      allowExitCodes: [0, 128],
    }),
    execGit(root, ["diff", "-M", "--numstat", "-z", `${source.oid}^1`, source.oid], {
      allowExitCodes: [0, 128],
    }),
  ])

  let nameStatusStdout = trackedNameRes.stdout
  let numstatStdout = trackedNumRes.stdout
  if (trackedNameRes.exitCode !== 0 || trackedNumRes.exitCode !== 0) {
    const [fbName, fbNum] = await Promise.all([
      execGit(root, ["diff-tree", "--no-commit-id", "-r", "--root", "-M", "--name-status", "-z", source.oid]),
      execGit(root, ["diff-tree", "--no-commit-id", "-r", "--root", "-M", "--numstat", "-z", source.oid]),
    ])
    nameStatusStdout = fbName.stdout
    numstatStdout = fbNum.stdout
  }

  const trackedEntries = parseNameStatusZ(nameStatusStdout, parseNumstatZ(numstatStdout), "changes")

  if (untrackedCheck.exitCode !== 0 || !untrackedCheck.stdout.trim()) {
    return trackedEntries
  }

  const [untrackedNameRes, untrackedNumRes] = await Promise.all([
    execGit(root, ["diff-tree", "--no-commit-id", "-r", "--root", "--name-status", "-z", `${source.oid}^3`]),
    execGit(root, ["diff-tree", "--no-commit-id", "-r", "--root", "--numstat", "-z", `${source.oid}^3`]),
  ])
  const untrackedEntries = parseNameStatusZ(
    untrackedNameRes.stdout,
    parseNumstatZ(untrackedNumRes.stdout),
    "untracked",
    "?",
  )

  return [...trackedEntries, ...untrackedEntries]
}

async function assertStashMatches(root: string, stash: Pick<GitStashItem, "ref" | "oid">): Promise<void> {
  const res = await execGit(root, ["rev-parse", "--verify", "--quiet", stash.ref], {
    allowExitCodes: [0, 1, 128],
  })
  if (res.exitCode !== 0 || res.stdout.trim() !== stash.oid) {
    throw new Error(`${stash.ref} changed on disk — stash list refreshed`)
  }
}
export async function applyStashFile(
  root: string,
  source: Extract<DiffSource, { mode: "stash" }>,
  entry: GitFileEntry,
): Promise<void> {
  await assertStashMatches(root, source)

  const paths = entry.oldPath ? [entry.oldPath, entry.path] : [entry.path]
  const patch =
    entry.section === "untracked"
      ? await execGit(root, [
          "--literal-pathspecs",
          "diff-tree",
          "--no-commit-id",
          "-r",
          "-M",
          "--root",
          "-p",
          "--binary",
          "--full-index",
          "-U3",
          `${source.oid}^3`,
          "--",
          ...paths,
        ])
      : await execGit(root, [
          "--literal-pathspecs",
          "diff",
          "-M",
          "--binary",
          "--full-index",
          "-U3",
          `${source.oid}^1`,
          source.oid,
          "--",
          ...paths,
        ])

  if (!patch.stdout) throw new Error(`No stash changes found for ${entry.path}`)
  await execGit(root, ["apply", "--"], { readonly: false, stdin: patch.stdout })
}


async function applyOrPopStash(
  root: string,
  stash: GitStashItem,
  subcommand: "apply" | "pop",
): Promise<{ conflicted: boolean }> {
  await assertStashMatches(root, stash)
  const res = await execGit(root, ["stash", subcommand, stash.ref], {
    readonly: false,
    allowExitCodes: [0, 1],
  })
  if (res.exitCode === 0) return { conflicted: false }
  const unmerged = await execGit(root, ["ls-files", "-u"])
  if (unmerged.stdout.trim().length > 0) return { conflicted: true }
  throw new Error(res.stderr.trim() || res.stdout.trim() || `git stash ${subcommand} failed`)
}

export async function applyStash(root: string, stash: GitStashItem): Promise<{ conflicted: boolean }> {
  return applyOrPopStash(root, stash, "apply")
}

export async function popStash(root: string, stash: GitStashItem): Promise<{ conflicted: boolean }> {
  return applyOrPopStash(root, stash, "pop")
}

export async function dropStash(root: string, stash: GitStashItem): Promise<void> {
  await assertStashMatches(root, stash)
  await execGit(root, ["stash", "drop", stash.ref], { readonly: false })
}

export async function renameStash(root: string, stash: GitStashItem, newMessage: string): Promise<string> {
  const clean = newMessage.replace(/\s+/g, " ").trim()
  if (!clean) {
    throw new Error("Stash message cannot be empty")
  }
  await assertStashMatches(root, stash)
  const metadata = await execGit(root, ["show", "-s", "--format=%T%x00%P", stash.oid])
  const [tree, parentLine] = metadata.stdout.trimEnd().split("\0")
  if (!tree) throw new Error(`Unable to read ${stash.ref} tree`)
  const parents = parentLine?.split(" ").filter(Boolean) ?? []
  const recreated = await execGit(
    root,
    ["commit-tree", tree, ...parents.flatMap((parent) => ["-p", parent]), "-m", clean],
    { readonly: false },
  )
  await execGit(root, ["stash", "store", "-m", clean, recreated.stdout.trim()], { readonly: false })
  await execGit(root, ["stash", "drop", `stash@{${stash.index + 1}}`], { readonly: false })
  return clean
}

/** Stashes one sidebar section: the index for `staged`, otherwise only the given paths. */
export async function stashSection(
  root: string,
  section: "staged" | "changes" | "untracked",
  paths: readonly string[],
): Promise<void> {
  const args =
    section === "staged"
      ? ["stash", "push", "--staged"]
      : section === "untracked"
        ? ["stash", "push", "--include-untracked", "--", ...paths]
        : ["stash", "push", "--", ...paths]
  await execGit(root, args, { readonly: false })
}
