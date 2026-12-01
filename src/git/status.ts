import { join } from "node:path"
import { execGit } from "./exec"
import { isImagePath } from "./binary"
import type { DiffSource, FileSection, FileStatus, GitFileEntry } from "./types"

const CONFLICT_CODES: Record<string, true> = {
  DD: true,
  AU: true,
  UD: true,
  UA: true,
  DU: true,
  AA: true,
  UU: true,
}

export interface NumstatInfo {
  additions: number
  deletions: number
  binary: boolean
}

export function parseNumstatZ(raw: string): Map<string, NumstatInfo> {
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

export function parseNameStatusZ(
  raw: string,
  stats: Map<string, NumstatInfo>,
  section: FileSection,
  statusOverride?: FileStatus,
): GitFileEntry[] {
  const tokens = raw.split("\0")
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
          id: `${section}:${path}`,
          path,
          oldPath: oldPath || undefined,
          section,
          status: statusOverride ?? normalizeStatusChar(statusChar),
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
          id: `${section}:${path}`,
          path,
          section,
          status: statusOverride ?? normalizeStatusChar(statusChar),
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
        id: `conflicts:${path}`,
        path,
        oldPath,
        section: "conflicts",
        status: "U",
        conflictCode: xy,
        additions: stat?.additions ?? 0,
        deletions: stat?.deletions ?? 0,
        binary: stat?.binary ?? isImagePath(path),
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
  return parseNameStatusZ(nameStatusRes.stdout, stats, "changes")
}
