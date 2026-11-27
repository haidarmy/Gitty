import { existsSync, lstatSync } from "node:fs"
import { isAbsolute, join, resolve, sep } from "node:path"
import { parseConflictMarkers, type ParsedConflictFile } from "../tree/conflicts"
import { inspectImageSide, isImagePath, MAX_BINARY_PREVIEW_BYTES, readGitBlob } from "./binary"
import { execGit } from "./exec"
import { MAX_PATCH_LINES } from "./patch"
import type { BinaryImageDiff, GitFileEntry, MergeState } from "./types"

export interface ConflictStageInfo {
  hasBase: boolean
  hasCurrent: boolean
  hasIncoming: boolean
  baseText?: string
  currentText?: string
  incomingText?: string
  binary: boolean
  imageDiff?: BinaryImageDiff
}

export interface LoadedConflictFile {
  path: string
  conflictCode: string
  worktreeExists: boolean
  binary: boolean
  worktreeText: string
  parsed: ParsedConflictFile
  stages: ConflictStageInfo
  truncated: boolean
  totalLines: number
}

function resolveInsideRoot(root: string, relPath: string): string {
  const resolvedRoot = resolve(root)
  const resolvedTarget = resolve(resolvedRoot, relPath)
  if (isAbsolute(relPath) || !resolvedTarget.startsWith(resolvedRoot + sep)) {
    throw new Error(`Refusing to access path outside repo root: ${relPath}`)
  }
  return resolvedTarget
}

async function readTextIfPresent(filePath: string): Promise<string | undefined> {
  try {
    if (!existsSync(filePath)) return undefined
    return (await Bun.file(filePath).text()).trim()
  } catch {
    return undefined
  }
}

async function revParseShort(root: string, rev: string): Promise<string> {
  const res = await execGit(root, ["rev-parse", "--short", rev], { allowExitCodes: [0, 128] })
  return res.exitCode === 0 && res.stdout.trim() ? res.stdout.trim() : rev
}

export async function loadMergeState(root: string): Promise<MergeState | undefined> {
  const gitDirRes = await execGit(root, ["rev-parse", "--git-dir"], { allowExitCodes: [0, 128] })
  if (gitDirRes.exitCode !== 0 || !gitDirRes.stdout.trim()) return undefined
  const gitDir = resolve(root, gitDirRes.stdout.trim())

  if (existsSync(join(gitDir, "MERGE_HEAD"))) {
    const mergeMsg = await readTextIfPresent(join(gitDir, "MERGE_MSG"))
    const firstLine = mergeMsg?.split(/\r?\n/)[0] ?? ""
    const branchMatch =
      /Merge (?:branch|tag|remote-tracking branch) '([^']+)'/.exec(firstLine) ??
      /Merge commit '([^']+)'/.exec(firstLine)
    const incomingLabel = branchMatch?.[1] || (await revParseShort(root, "MERGE_HEAD"))
    return { kind: "merge", incomingLabel }
  }

  const rebaseMergeHead = await readTextIfPresent(join(gitDir, "rebase-merge", "head-name"))
  const rebaseApplyHead = await readTextIfPresent(join(gitDir, "rebase-apply", "head-name"))
  if (rebaseMergeHead || rebaseApplyHead || existsSync(join(gitDir, "REBASE_HEAD"))) {
    const rawHead = rebaseMergeHead || rebaseApplyHead
    const incomingLabel = rawHead
      ? rawHead.replace(/^refs\/heads\//, "")
      : await revParseShort(root, "REBASE_HEAD")
    return { kind: "rebase", incomingLabel }
  }

  if (existsSync(join(gitDir, "CHERRY_PICK_HEAD"))) {
    return { kind: "cherry-pick", incomingLabel: await revParseShort(root, "CHERRY_PICK_HEAD") }
  }

  if (existsSync(join(gitDir, "REVERT_HEAD"))) {
    return { kind: "revert", incomingLabel: await revParseShort(root, "REVERT_HEAD") }
  }

  return undefined
}

async function probeWorktreeFile(absPath: string): Promise<{ exists: boolean; binary: boolean }> {
  let exists = false
  try {
    exists = lstatSync(absPath).isFile()
  } catch {
    return { exists: false, binary: false }
  }
  if (!exists) return { exists: false, binary: false }
  const file = Bun.file(absPath)
  if (file.size === 0) return { exists: true, binary: false }
  const sample = await file.slice(0, 8192).bytes()
  return { exists: true, binary: sample.includes(0) }
}

async function readStageText(root: string, stage: 1 | 2 | 3, path: string, present: boolean): Promise<string | undefined> {
  if (!present) return undefined
  const res = await execGit(root, ["show", `:${stage}:${path}`], { allowExitCodes: [0, 128] })
  return res.exitCode === 0 ? res.stdout : undefined
}

export async function loadConflictFile(root: string, entry: GitFileEntry): Promise<LoadedConflictFile> {
  const absPath = resolveInsideRoot(root, entry.path)
  const [lsRes, probe] = await Promise.all([
    execGit(root, ["ls-files", "-u", "-z", "--", entry.path]),
    probeWorktreeFile(absPath),
  ])

  const stagesPresent = new Set<string>()
  for (const record of lsRes.stdout.split("\0")) {
    if (!record) continue
    const m = / ([123])\t/.exec(record)
    if (m?.[1]) stagesPresent.add(m[1])
  }

  const hasBase = stagesPresent.has("1")
  const hasCurrent = stagesPresent.has("2")
  const hasIncoming = stagesPresent.has("3")
  const conflictCode = entry.conflictCode ?? "UU"

  if (entry.binary || probe.binary || isImagePath(entry.path)) {
    const [beforeRaw, afterRaw] = await Promise.all([
      hasCurrent ? readGitBlob(root, `:2:${entry.path}`) : Promise.resolve(undefined),
      hasIncoming ? readGitBlob(root, `:3:${entry.path}`) : Promise.resolve(undefined),
    ])
    const before = inspectImageSide(beforeRaw, entry.path)
    const after = inspectImageSide(afterRaw, entry.path)
    const imageDiff = before || after ? { before, after } : undefined
    return {
      path: entry.path,
      conflictCode,
      worktreeExists: probe.exists,
      binary: true,
      worktreeText: "",
      parsed: parseConflictMarkers(""),
      stages: {
        hasBase,
        hasCurrent,
        hasIncoming,
        binary: true,
        imageDiff,
      },
      truncated: false,
      totalLines: 0,
    }
  }

  const [baseText, currentText, incomingText, worktreeText] = await Promise.all([
    readStageText(root, 1, entry.path, hasBase),
    readStageText(root, 2, entry.path, hasCurrent),
    readStageText(root, 3, entry.path, hasIncoming),
    probe.exists && Bun.file(absPath).size <= MAX_BINARY_PREVIEW_BYTES
      ? Bun.file(absPath).text()
      : Promise.resolve(""),
  ])

  if (currentText?.includes("\0") || incomingText?.includes("\0")) {
    return {
      path: entry.path,
      conflictCode,
      worktreeExists: probe.exists,
      binary: true,
      worktreeText: "",
      parsed: parseConflictMarkers(""),
      stages: {
        hasBase,
        hasCurrent,
        hasIncoming,
        binary: true,
      },
      truncated: false,
      totalLines: 0,
    }
  }

  const parsed = parseConflictMarkers(worktreeText)
  const totalLines = parsed.lineCount
  const truncated = totalLines > MAX_PATCH_LINES

  return {
    path: entry.path,
    conflictCode,
    worktreeExists: probe.exists,
    binary: false,
    worktreeText,
    parsed,
    stages: {
      hasBase,
      hasCurrent,
      hasIncoming,
      baseText,
      currentText,
      incomingText,
      binary: false,
    },
    truncated,
    totalLines,
  }
}

export async function writeResolvedFile(root: string, relPath: string, content: string): Promise<void> {
  const target = resolveInsideRoot(root, relPath)
  await Bun.write(target, content)
}

export async function resolveNonMarkerConflict(
  root: string,
  entry: GitFileEntry,
  choice: "current" | "incoming" | "delete" | "base",
  stages: ConflictStageInfo,
): Promise<"staged" | "unstaged"> {
  const target = resolveInsideRoot(root, entry.path)

  if (choice === "delete") {
    await execGit(root, ["rm", "-f", "--", entry.path], { readonly: false })
    return "staged"
  }

  if (choice === "current") {
    if (stages.hasCurrent) {
      await execGit(root, ["restore", "--ours", "--worktree", "--", entry.path], { readonly: false })
      return "unstaged"
    }
    await execGit(root, ["rm", "-f", "--", entry.path], { readonly: false })
    return "staged"
  }

  if (choice === "incoming") {
    if (stages.hasIncoming) {
      await execGit(root, ["restore", "--theirs", "--worktree", "--", entry.path], { readonly: false })
      return "unstaged"
    }
    await execGit(root, ["rm", "-f", "--", entry.path], { readonly: false })
    return "staged"
  }

  if (!stages.hasBase) {
    throw new Error("No common ancestor version available")
  }
  const blob = await readGitBlob(root, `:1:${entry.path}`)
  if (!blob?.bytes) {
    throw new Error("No common ancestor version available")
  }
  await Bun.write(target, blob.bytes)
  return "unstaged"
}

export async function resetConflictMarkers(root: string, path: string): Promise<void> {
  resolveInsideRoot(root, path)
  await execGit(root, ["restore", "--merge", "--worktree", "--", path], { readonly: false })
}
