import { imageInfo, type ImageInfo } from "@opentui/core"
import { existsSync, lstatSync, readFileSync, realpathSync } from "node:fs"
import { rm } from "node:fs/promises"
import { basename, isAbsolute, join, relative, resolve, sep } from "node:path"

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

export interface WorkspaceRepo {
  repo: RepoContext
  label: string
  kind: "root" | "submodule"
  changedCount: number
}

export interface GitRefItem {
  ref: string
  range: string
  label: string
  kind: "branch" | "commit"
  detail: string
}

export interface BinaryImageSide {
  bytes?: Uint8Array
  byteSize: number
  tooLarge: boolean
  info?: Pick<ImageInfo, "width" | "height" | "format" | "hasAlpha">
  error?: string
}

export interface BinaryImageDiff {
  before?: BinaryImageSide
  after?: BinaryImageSide
}

export interface PatchResult {
  patch: string
  binary: boolean
  truncated: boolean
  empty: boolean
  totalLines: number
  imageDiff?: BinaryImageDiff
}

export const MAX_BINARY_PREVIEW_BYTES = 64 * 1024 * 1024

export function isImagePath(path: string): boolean {
  return /\.(gif|jpe?g|png|webp)$/i.test(path)
}

async function collectBytes(
  stream: ReadableStream<Uint8Array>,
  maxBytes: number,
  onTooLarge?: () => void,
): Promise<Uint8Array | null> {
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (size + value.byteLength > maxBytes) {
      onTooLarge?.()
      await reader.cancel()
      return null
    }
    chunks.push(value)
    size += value.byteLength
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

async function readGitBlob(root: string, spec: string): Promise<BinaryImageSide | undefined> {
  const proc = Bun.spawn(["git", "cat-file", "-p", spec], {
    cwd: root,
    env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" },
    stdout: "pipe",
    stderr: "pipe",
  })
  const [bytes, stderr, exitCode] = await Promise.all([
    collectBytes(proc.stdout, MAX_BINARY_PREVIEW_BYTES, () => proc.kill()),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  if (bytes === null) return { byteSize: MAX_BINARY_PREVIEW_BYTES, tooLarge: true, error: "Image exceeds 64 MiB limit" }
  if (exitCode === 128) return undefined
  if (exitCode !== 0) throw new Error(stderr.trim() || `git cat-file failed (${exitCode})`)
  return { bytes, byteSize: bytes.byteLength, tooLarge: false }
}

async function readWorkingBlob(root: string, path: string): Promise<BinaryImageSide | undefined> {
  const repoRoot = resolve(root)
  const absolutePath = resolve(repoRoot, path)
  if (isAbsolute(path) || !absolutePath.startsWith(`${repoRoot}${sep}`)) return undefined
  try {
    if (!lstatSync(absolutePath).isFile()) return undefined
  } catch {
    return undefined
  }
  const file = Bun.file(absolutePath)
  const byteSize = file.size
  if (byteSize > MAX_BINARY_PREVIEW_BYTES) {
    return { byteSize, tooLarge: true, error: "Image exceeds 64 MiB limit" }
  }
  const bytes = await collectBytes(file.stream(), MAX_BINARY_PREVIEW_BYTES)
  return bytes === null
    ? { byteSize, tooLarge: true, error: "Image exceeds 64 MiB limit" }
    : { bytes, byteSize: bytes.byteLength, tooLarge: false }
}

function inspectImageSide(side: BinaryImageSide | undefined, path: string): BinaryImageSide | undefined {
  if (!side) return undefined
  if (side.tooLarge) {
    return isImagePath(path) ? side : undefined
  }
  if (!side.bytes || side.bytes.byteLength === 0) return undefined
  try {
    const { width, height, format, hasAlpha } = imageInfo(side.bytes)
    return { ...side, info: { width, height, format, hasAlpha } }
  } catch (err) {
    if (!isImagePath(path)) return undefined
    return {
      ...side,
      bytes: undefined,
      error: err instanceof Error ? err.message : "Unsupported or malformed image",
    }
  }
}

export async function loadBinaryImageDiff(
  root: string,
  entry: GitFileEntry,
  source: DiffSource,
): Promise<BinaryImageDiff | undefined> {
  const path = entry.path
  const oldPath = entry.oldPath ?? path
  if (!isImagePath(path) && !isImagePath(oldPath)) {
    return undefined
  }

  let before: BinaryImageSide | undefined
  let after: BinaryImageSide | undefined

  if (source.mode === "ref") {
    const separator = source.range.includes("...") ? "..." : ".."
    const splitAt = source.range.indexOf(separator)
    if (splitAt === -1) throw new Error(`Invalid diff range: ${source.range}`)
    const left = source.range.slice(0, splitAt)
    const right = source.range.slice(splitAt + separator.length)
    let oldRev = left
    if (separator === "...") {
      const mb = await execGit(root, ["merge-base", left, right], { allowExitCodes: [0, 1, 128] })
      if (mb.exitCode === 0 && mb.stdout.trim()) {
        oldRev = mb.stdout.trim()
      }
    }
    if (entry.status !== "A") before = await readGitBlob(root, `${oldRev}:${oldPath}`)
    if (entry.status !== "D") after = await readGitBlob(root, `${right}:${path}`)
  } else if (entry.section === "staged") {
    if (entry.status !== "A") before = await readGitBlob(root, `HEAD:${oldPath}`)
    if (entry.status !== "D") after = await readGitBlob(root, `:${path}`)
  } else if (entry.section === "changes") {
    if (entry.status !== "A") {
      before = (await readGitBlob(root, `:${oldPath}`)) ?? (await readGitBlob(root, `HEAD:${oldPath}`))
    }
    if (entry.status !== "D") after = await readWorkingBlob(root, path)
  } else {
    after = await readWorkingBlob(root, path)
  }

  const beforeImage = inspectImageSide(before, oldPath)
  const afterImage = inspectImageSide(after, path)
  return beforeImage || afterImage ? { before: beforeImage, after: afterImage } : undefined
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
  opts?: { allowExitCodes?: number[]; readonly?: boolean; stdin?: string },
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  const readonly = opts?.readonly !== false
  const allowExitCodes = opts?.allowExitCodes ?? [0]
  const env = readonly ? { ...process.env, GIT_OPTIONAL_LOCKS: "0" } : process.env
  const proc = Bun.spawn(["git", ...args], {
    cwd,
    env,
    stdin: opts?.stdin !== undefined ? new TextEncoder().encode(opts.stdin) : undefined,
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
    if (isImagePath(relPath)) return { additions: 0, deletions: 0, binary: true }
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
    const imageDiff = await loadBinaryImageDiff(root, entry, source)
    return { patch: "", binary: true, truncated: false, empty: false, totalLines: 0, imageDiff }
  }

  let rawPatch = ""
  if (source.mode === "working") {
    if (entry.section === "staged") {
      const res = await execGit(root, [
        "diff",
        "--cached",
        "--no-color",
        "--no-ext-diff",
        "-U999999",
        "--",
        entry.path,
      ])
      rawPatch = res.stdout
    } else if (entry.section === "changes") {
      const res = await execGit(root, [
        "diff",
        "--no-color",
        "--no-ext-diff",
        "-U999999",
        "--",
        entry.path,
      ])
      rawPatch = res.stdout
    } else {
      const res = await execGit(
        root,
        ["diff", "--no-index", "--no-color", "-U999999", "--", "/dev/null", entry.path],
        { allowExitCodes: [0, 1] },
      )
      rawPatch = res.stdout
    }
  } else {
    const res = await execGit(
      root,
      ["diff", "--no-color", "--no-ext-diff", "-U999999", source.range, "--", entry.path],
      { allowExitCodes: [0, 128] },
    )
    if (res.exitCode !== 0) {
      const fallback = await execGit(root, [
        "show",
        "--format=",
        "--no-color",
        "-U999999",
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
    const imageDiff = await loadBinaryImageDiff(root, entry, source)
    return { patch: "", binary: true, truncated: false, empty: false, totalLines: 0, imageDiff }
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

export async function commitChanges(root: string, message: string): Promise<void> {
  const trimmed = message.trim()
  if (!trimmed) {
    throw new Error("Commit message cannot be empty")
  }
  await execGit(root, ["commit", "-m", trimmed], { readonly: false })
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

export async function stageChunk(
  root: string,
  entry: GitFileEntry,
  chunkPatch: string,
): Promise<void> {
  if (entry.section === "untracked") {
    await stageFile(root, entry.path)
    return
  }
  await execGit(root, ["apply", "--cached", "--unidiff-zero", "-"], {
    readonly: false,
    stdin: chunkPatch,
  })
}

export async function unstageChunk(
  root: string,
  entry: GitFileEntry,
  chunkPatch: string,
  hasCommits: boolean,
): Promise<void> {
  if (entry.section !== "staged") {
    throw new Error("Chunk is not staged")
  }
  if (!hasCommits && entry.status === "A") {
    await execGit(root, ["apply", "--cached", "--reverse", "--unidiff-zero", "-"], {
      readonly: false,
      stdin: chunkPatch,
    })
    return
  }
  await execGit(root, ["apply", "--cached", "--reverse", "--unidiff-zero", "-"], {
    readonly: false,
    stdin: chunkPatch,
  })
}

export async function revertChunk(
  root: string,
  entry: GitFileEntry,
  chunkPatch: string,
): Promise<void> {
  if (entry.section === "staged") {
    throw new Error("Unstage chunk before reverting")
  }
  if (entry.section === "untracked") {
    await discardFile(root, entry)
    return
  }
  await execGit(root, ["apply", "--reverse", "--unidiff-zero", "-"], {
    readonly: false,
    stdin: chunkPatch,
  })
}

const WATCHED_GIT_FILES = new Set([
  ".git/index",
  ".git/HEAD",
  ".git/MERGE_HEAD",
  ".git/REBASE_HEAD",
  ".git/CHERRY_PICK_HEAD",
  ".git/REVERT_HEAD",
])

export function shouldHandleWatchEvent(filename: string | null | undefined): boolean {
  if (!filename) return true
  const normalized = filename.replace(/\\/g, "/").replace(/^\.\//, "")
  if (!normalized || normalized === ".git") return false
  if (/(^|\/)\.DS_Store$/.test(normalized)) return false
  if (/(^|\/)node_modules(\/|$)/.test(normalized)) return false
  if (normalized.startsWith(".git/")) {
    const gitSubPath = normalized.replace(/^\.git\/(?:modules\/[^/]+\/)+/, ".git/")
    return WATCHED_GIT_FILES.has(gitSubPath) || gitSubPath.startsWith(".git/refs/")
  }
  return true
}

const superRootCache = new Map<string, string>()

async function resolveSuperRoot(startRoot: string): Promise<string> {
  const cached = superRootCache.get(startRoot)
  if (cached) return cached
  let superRoot = realpathSync(startRoot)
  for (let depth = 0; depth < 8; depth++) {
    const res = await execGit(superRoot, ["rev-parse", "--show-superproject-working-tree"], {
      allowExitCodes: [0, 128],
    })
    const parent = res.stdout.trim()
    if (res.exitCode !== 0 || !parent) break
    superRoot = realpathSync(parent)
  }
  superRootCache.set(startRoot, superRoot)
  superRootCache.set(superRoot, superRoot)
  return superRoot
}

function readSubmodulePaths(parentRoot: string): string[] {
  const gitmodulesPath = join(parentRoot, ".gitmodules")
  if (!existsSync(gitmodulesPath)) return []
  try {
    const content = readFileSync(gitmodulesPath, "utf8")
    const paths: string[] = []
    for (const line of content.split(/\r?\n/)) {
      const match = /^\s*path\s*=\s*(.+?)\s*$/.exec(line)
      if (match?.[1]) {
        const cleaned = match[1].replace(/^"(.*)"$/, "$1").trim()
        if (cleaned) paths.push(cleaned)
      }
    }
    return paths
  } catch {
    return []
  }
}

function discoverSubmoduleRoots(superRoot: string): string[] {
  const roots: string[] = [superRoot]
  const seen = new Set<string>([superRoot])

  const visit = (parentRoot: string): void => {
    for (const relPath of readSubmodulePaths(parentRoot)) {
      const candidate = join(parentRoot, relPath)
      if (!existsSync(join(candidate, ".git"))) continue
      try {
        const canonical = realpathSync(candidate)
        if (!seen.has(canonical)) {
          seen.add(canonical)
          roots.push(canonical)
          superRootCache.set(canonical, superRoot)
          visit(canonical)
        }
      } catch {
        // Ignore broken symlink or inaccessible submodule dir
      }
    }
  }

  visit(superRoot)
  return roots
}

async function loadQuickRepoStatus(root: string): Promise<{ repo: RepoContext; changedCount: number }> {
  const res = await execGit(
    root,
    ["status", "--porcelain=v2", "--branch", "-z", "-unormal"],
    { allowExitCodes: [0, 128] },
  )
  if (res.exitCode !== 0) {
    const fallback = await resolveRepo(root)
    return { repo: fallback, changedCount: 0 }
  }

  let oid = ""
  let head = ""
  let changedCount = 0
  const tokens = res.stdout.split("\0")
  let i = 0
  while (i < tokens.length) {
    const rec = tokens[i]
    if (!rec) {
      i++
      continue
    }
    if (rec.startsWith("# ")) {
      if (rec.startsWith("# branch.oid ")) {
        oid = rec.slice("# branch.oid ".length).trim()
      } else if (rec.startsWith("# branch.head ")) {
        head = rec.slice("# branch.head ".length).trim()
      }
      i++
      continue
    }
    const tag = rec[0]
    if (tag === "2") {
      changedCount++
      i += 2
    } else if (tag === "1" || tag === "u" || tag === "?") {
      changedCount++
      i += 1
    } else {
      i += 1
    }
  }

  const hasCommits = Boolean(oid && oid !== "(initial)")
  const headSha = hasCommits ? oid.slice(0, 7) : "unborn"
  const isDetached = head === "(detached)"
  const branch = isDetached ? headSha : head && head !== "(unknown)" ? head : "main"

  return {
    repo: {
      root,
      branch,
      headSha,
      isDetached,
      hasCommits,
    },
    changedCount,
  }
}

export async function loadWorkspaceRepos(startRoot: string): Promise<WorkspaceRepo[]> {
  const superRoot = await resolveSuperRoot(startRoot)
  const roots = discoverSubmoduleRoots(superRoot)
  const CONCURRENCY = 8
  const results = new Array<WorkspaceRepo>(roots.length)

  for (let offset = 0; offset < roots.length; offset += CONCURRENCY) {
    const slice = roots.slice(offset, offset + CONCURRENCY)
    await Promise.all(
      slice.map(async (rootPath, idx) => {
        const globalIdx = offset + idx
        const { repo, changedCount } = await loadQuickRepoStatus(rootPath)
        if (globalIdx === 0) {
          results[globalIdx] = {
            repo,
            label: basename(rootPath) || rootPath,
            kind: "root",
            changedCount,
          }
        } else {
          const rel = relative(superRoot, rootPath).replace(/\\/g, "/")
          results[globalIdx] = {
            repo,
            label: rel || basename(rootPath) || rootPath,
            kind: "submodule",
            changedCount,
          }
        }
      }),
    )
  }

  return results
}
