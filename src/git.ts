import { rm } from "node:fs/promises"
import { join, resolve, sep } from "node:path"

export class NotAGitRepoError extends Error {
  constructor(cwd: string) {
    super(`${cwd} is not inside a git repository.`)
    this.name = "NotAGitRepoError"
  }
}

export type FileSection = "staged" | "changes" | "untracked"
export type FileStatus = "M" | "A" | "D" | "R" | "C" | "U" | "?"

export type DiffSource =
  | { mode: "working" }
  | { mode: "ref"; ref: string; range: string; label: string; kind: "branch" | "commit" }

export interface GitFileEntry {
  id: string
  path: string
  oldPath?: string
  section: FileSection
  status: FileStatus
  additions: number
  deletions: number
  binary: boolean
}

export interface RepoContext {
  root: string
  branch: string
  headSha: string
  isDetached: boolean
  hasCommits: boolean
}

export interface GitRefItem {
  ref: string
  range: string
  label: string
  kind: "branch" | "commit"
  detail: string
}

export interface PatchResult {
  patch: string
  binary: boolean
  truncated: boolean
  empty: boolean
  totalLines: number
}

// ponytail: ceiling 8k lines to avoid native render stall; virtualize chunks if larger diffs needed
export const MAX_PATCH_LINES = 8000

const CONFLICT_CODES: Record<string, true> = {
  DD: true,
  AU: true,
  UD: true,
  UA: true,
  DU: true,
  AA: true,
  UU: true,
}

export async function execGit(
  cwd: string,
  args: string[],
  opts?: { allowExitCodes?: number[]; readonly?: boolean },
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  const readonly = opts?.readonly !== false
  const allowExitCodes = opts?.allowExitCodes ?? [0]
  const env = readonly ? { ...process.env, GIT_OPTIONAL_LOCKS: "0" } : process.env
  const proc = Bun.spawn(["git", ...args], {
    cwd,
    env,
    stdout: "pipe",
    stderr: "pipe",
  })
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  if (!allowExitCodes.includes(exitCode)) {
    throw new Error(stderr.trim() || `git ${args[0]} failed (${exitCode})`)
  }
  return { stdout, stderr, exitCode }
}

export async function resolveRepo(cwd: string): Promise<RepoContext> {
  const top = await execGit(cwd, ["rev-parse", "--show-toplevel"], { allowExitCodes: [0, 128] })
  if (top.exitCode !== 0 || !top.stdout.trim()) {
    throw new NotAGitRepoError(cwd)
  }
  const root = top.stdout.trim()
  const [branchRes, shaRes] = await Promise.all([
    execGit(root, ["rev-parse", "--abbrev-ref", "HEAD"], { allowExitCodes: [0, 128] }),
    execGit(root, ["rev-parse", "--short", "HEAD"], { allowExitCodes: [0, 128] }),
  ])

  if (shaRes.exitCode !== 0 || !shaRes.stdout.trim()) {
    const sym = await execGit(root, ["symbolic-ref", "--short", "HEAD"], { allowExitCodes: [0, 128] })
    const branch = sym.exitCode === 0 && sym.stdout.trim() ? sym.stdout.trim() : "main"
    return {
      root,
      branch,
      headSha: "unborn",
      isDetached: false,
      hasCommits: false,
    }
  }

  const headSha = shaRes.stdout.trim()
  const rawBranch = branchRes.stdout.trim() || "HEAD"
  const isDetached = rawBranch === "HEAD"
  return {
    root,
    branch: isDetached ? headSha : rawBranch,
    headSha,
    isDetached,
    hasCommits: true,
  }
}

interface NumstatInfo {
  additions: number
  deletions: number
  binary: boolean
}

function parseNumstatZ(raw: string): Map<string, NumstatInfo> {
  const map = new Map<string, NumstatInfo>()
  if (!raw) return map
  const parts = raw.split("\0")
  let i = 0
  while (i < parts.length) {
    const token = parts[i]
    if (!token) {
      i++
      continue
    }
    const firstTab = token.indexOf("\t")
    if (firstTab === -1) {
      i++
      continue
    }
    const secondTab = token.indexOf("\t", firstTab + 1)
    if (secondTab === -1) {
      i++
      continue
    }
    const addStr = token.slice(0, firstTab)
    const delStr = token.slice(firstTab + 1, secondTab)
    const rest = token.slice(secondTab + 1)
    const binary = addStr === "-" || delStr === "-"
    const additions = binary ? 0 : Number.parseInt(addStr, 10) || 0
    const deletions = binary ? 0 : Number.parseInt(delStr, 10) || 0

    if (rest === "") {
      // Rename or copy in -z numstat: `add\tdel\t\0oldPath\0newPath\0`
      const newPath = parts[i + 2] ?? parts[i + 1] ?? ""
      if (newPath) {
        map.set(newPath, { additions, deletions, binary })
      }
      i += 3
    } else {
      map.set(rest, { additions, deletions, binary })
      i++
    }
  }
  return map
}

function normalizeStatusChar(c: string): FileStatus {
  if (c === "M" || c === "A" || c === "D" || c === "R" || c === "C" || c === "U" || c === "?") {
    return c
  }
  if (c === "T") return "M"
  return "M"
}

async function inspectUntrackedFile(root: string, relPath: string): Promise<NumstatInfo> {
  try {
    const file = Bun.file(join(root, relPath))
    const size = file.size
    if (size === 0) return { additions: 0, deletions: 0, binary: false }
    const probeBytes = new Uint8Array(await file.slice(0, 8192).arrayBuffer())
    for (let i = 0; i < probeBytes.length; i++) {
      if (probeBytes[i] === 0) {
        return { additions: 0, deletions: 0, binary: true }
      }
    }
    const text = await file.text()
    if (text.length === 0) return { additions: 0, deletions: 0, binary: false }
    const lines = text.split("\n")
    const additions = text.endsWith("\n") ? lines.length - 1 : lines.length
    return { additions: Math.max(0, additions), deletions: 0, binary: false }
  } catch {
    return { additions: 0, deletions: 0, binary: false }
  }
}

export async function loadWorkingFiles(root: string): Promise<GitFileEntry[]> {
  const [statusRes, stagedNumRes, unstagedNumRes] = await Promise.all([
    execGit(root, ["status", "--porcelain=v1", "-z", "-uall"]),
    execGit(root, ["diff", "--cached", "--numstat", "-z"], { allowExitCodes: [0, 1] }),
    execGit(root, ["diff", "--numstat", "-z"], { allowExitCodes: [0, 1] }),
  ])

  const stagedStats = parseNumstatZ(stagedNumRes.stdout)
  const unstagedStats = parseNumstatZ(unstagedNumRes.stdout)

  const entries: GitFileEntry[] = []
  const untrackedQueue: GitFileEntry[] = []

  const tokens = statusRes.stdout.split("\0")
  let i = 0
  while (i < tokens.length) {
    const record = tokens[i]
    if (!record || record.length < 3) {
      i++
      continue
    }
    const x = record[0]!
    const y = record[1]!
    const xy = `${x}${y}`
    const path = record.slice(3)
    let oldPath: string | undefined
    if (x === "R" || x === "C" || y === "R" || y === "C") {
      oldPath = tokens[i + 1] || undefined
      i += 2
    } else {
      i += 1
    }

    if (xy === "??") {
      const entry: GitFileEntry = {
        id: `untracked:${path}`,
        path,
        section: "untracked",
        status: "?",
        additions: 0,
        deletions: 0,
        binary: false,
      }
      entries.push(entry)
      untrackedQueue.push(entry)
      continue
    }

    if (CONFLICT_CODES[xy]) {
      const stat = unstagedStats.get(path)
      entries.push({
        id: `changes:${path}`,
        path,
        oldPath,
        section: "changes",
        status: "U",
        additions: stat?.additions ?? 0,
        deletions: stat?.deletions ?? 0,
        binary: stat?.binary ?? false,
      })
      continue
    }

    if (x !== " " && x !== "?") {
      const stat = stagedStats.get(path)
      entries.push({
        id: `staged:${path}`,
        path,
        oldPath,
        section: "staged",
        status: normalizeStatusChar(x),
        additions: stat?.additions ?? 0,
        deletions: stat?.deletions ?? 0,
        binary: stat?.binary ?? false,
      })
    }

    if (y !== " " && y !== "?") {
      const stat = unstagedStats.get(path)
      entries.push({
        id: `changes:${path}`,
        path,
        oldPath: x === "R" || x === "C" ? undefined : oldPath,
        section: "changes",
        status: normalizeStatusChar(y),
        additions: stat?.additions ?? 0,
        deletions: stat?.deletions ?? 0,
        binary: stat?.binary ?? false,
      })
    }
  }

  if (untrackedQueue.length > 0) {
    await Promise.all(
      untrackedQueue.map(async (entry) => {
        const info = await inspectUntrackedFile(root, entry.path)
        entry.additions = info.additions
        entry.binary = info.binary
      }),
    )
  }

  return entries
}

export async function loadRefFiles(
  root: string,
  source: Extract<DiffSource, { mode: "ref" }>,
): Promise<GitFileEntry[]> {
  let nameStatusRes = await execGit(root, ["diff", "--name-status", "-z", source.range], {
    allowExitCodes: [0, 128],
  })
  let numstatRes: { stdout: string; stderr: string; exitCode: number }

  if (nameStatusRes.exitCode !== 0) {
    ;[nameStatusRes, numstatRes] = await Promise.all([
      execGit(root, ["diff-tree", "--no-commit-id", "-r", "--root", "--name-status", "-z", source.ref]),
      execGit(root, ["diff-tree", "--no-commit-id", "-r", "--root", "--numstat", "-z", source.ref]),
    ])
  } else {
    numstatRes = await execGit(root, ["diff", "--numstat", "-z", source.range])
  }

  const stats = parseNumstatZ(numstatRes.stdout)
  const tokens = nameStatusRes.stdout.split("\0")
  const entries: GitFileEntry[] = []
  let i = 0
  while (i < tokens.length) {
    const rawStatus = tokens[i]
    if (!rawStatus) {
      i++
      continue
    }
    const statusChar = rawStatus[0]!
    if (statusChar === "R" || statusChar === "C") {
      const oldPath = tokens[i + 1] ?? ""
      const path = tokens[i + 2] ?? ""
      if (path) {
        const stat = stats.get(path)
        entries.push({
          id: `changes:${path}`,
          path,
          oldPath: oldPath || undefined,
          section: "changes",
          status: normalizeStatusChar(statusChar),
          additions: stat?.additions ?? 0,
          deletions: stat?.deletions ?? 0,
          binary: stat?.binary ?? false,
        })
      }
      i += 3
    } else {
      const path = tokens[i + 1] ?? ""
      if (path) {
        const stat = stats.get(path)
        entries.push({
          id: `changes:${path}`,
          path,
          section: "changes",
          status: normalizeStatusChar(statusChar),
          additions: stat?.additions ?? 0,
          deletions: stat?.deletions ?? 0,
          binary: stat?.binary ?? false,
        })
      }
      i += 2
    }
  }
  return entries
}

export async function loadFilePatch(
  root: string,
  entry: GitFileEntry,
  source: DiffSource,
): Promise<PatchResult> {
  if (entry.binary) {
    return { patch: "", binary: true, truncated: false, empty: false, totalLines: 0 }
  }

  let rawPatch = ""
  if (source.mode === "working") {
    if (entry.section === "staged") {
      const res = await execGit(root, ["diff", "--cached", "--no-color", "--no-ext-diff", "-U3", "--", entry.path])
      rawPatch = res.stdout
    } else if (entry.section === "changes") {
      const res = await execGit(root, ["diff", "--no-color", "--no-ext-diff", "-U3", "--", entry.path])
      rawPatch = res.stdout
    } else {
      const res = await execGit(
        root,
        ["diff", "--no-index", "--no-color", "-U3", "--", "/dev/null", entry.path],
        { allowExitCodes: [0, 1] },
      )
      rawPatch = res.stdout
    }
  } else {
    const res = await execGit(
      root,
      ["diff", "--no-color", "--no-ext-diff", "-U3", source.range, "--", entry.path],
      { allowExitCodes: [0, 128] },
    )
    if (res.exitCode !== 0) {
      const fallback = await execGit(root, [
        "show",
        "--format=",
        "--no-color",
        "-U3",
        source.ref,
        "--",
        entry.path,
      ])
      rawPatch = fallback.stdout
    } else {
      rawPatch = res.stdout
    }
  }

  const binary = /^Binary files /m.test(rawPatch) || /^GIT binary patch$/m.test(rawPatch)
  if (binary) {
    return { patch: "", binary: true, truncated: false, empty: false, totalLines: 0 }
  }

  if (rawPatch.trim().length === 0) {
    return { patch: "", binary: false, truncated: false, empty: true, totalLines: 0 }
  }

  const lines = rawPatch.split("\n")
  const totalLines = lines.length
  const truncated = totalLines > MAX_PATCH_LINES
  const patch = truncated ? `${lines.slice(0, MAX_PATCH_LINES).join("\n")}\n` : rawPatch

  return {
    patch,
    binary: false,
    truncated,
    empty: false,
    totalLines,
  }
}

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

export async function stageFile(root: string, path: string): Promise<void> {
  await execGit(root, ["add", "-A", "--", path], { readonly: false })
}

export async function unstageFile(root: string, path: string, hasCommits: boolean): Promise<void> {
  if (hasCommits) {
    await execGit(root, ["restore", "--staged", "--", path], { readonly: false })
  } else {
    await execGit(root, ["rm", "--cached", "-f", "--", path], { readonly: false })
  }
}

export async function stageAll(root: string): Promise<void> {
  await execGit(root, ["add", "-A"], { readonly: false })
}

export async function unstageAll(root: string, hasCommits: boolean): Promise<void> {
  if (hasCommits) {
    await execGit(root, ["reset"], { readonly: false })
  } else {
    await execGit(root, ["rm", "-r", "--cached", "."], { readonly: false })
  }
}

export async function discardFile(root: string, entry: GitFileEntry): Promise<void> {
  if (entry.section === "staged") {
    throw new Error("Unstage file before discarding")
  }
  if (entry.section === "untracked") {
    const resolvedRoot = resolve(root)
    const resolvedTarget = resolve(resolvedRoot, entry.path)
    if (!resolvedTarget.startsWith(resolvedRoot + sep)) {
      throw new Error(`Refusing to delete path outside repo root: ${entry.path}`)
    }
    await rm(resolvedTarget, { force: true, recursive: true })
    return
  }
  await execGit(root, ["restore", "--worktree", "--", entry.path], { readonly: false })
}
