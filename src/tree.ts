import type { DiffSource, FileSection, GitFileEntry } from "./git"

export type SidebarViewMode = "tree" | "list"

export type SidebarRow =
  | {
      kind: "section"
      id: string
      section: FileSection
      label: string
      count: number
      collapsed: boolean
    }
  | {
      kind: "dir"
      id: string
      section: FileSection
      dirPath: string
      name: string
      depth: number
      collapsed: boolean
    }
  | {
      kind: "file"
      id: string
      entry: GitFileEntry
      depth: number
      displayName: string
      dirLabel: string
    }

export const SECTION_META: Record<FileSection, { label: string; badge: string }> = {
  staged: { label: "STAGED CHANGES", badge: "STAGED" },
  changes: { label: "CHANGES", badge: "WORKING" },
  untracked: { label: "UNTRACKED", badge: "UNTRACKED" },
}

const SECTION_ORDER: readonly FileSection[] = ["staged", "changes", "untracked"]

interface DirNode {
  name: string
  path: string
  dirs: Map<string, DirNode>
  files: GitFileEntry[]
}

function splitPath(p: string): { dir: string; base: string; parts: string[] } {
  const parts = p.split("/").filter(Boolean)
  const base = parts[parts.length - 1] ?? p
  const dir = parts.length > 1 ? parts.slice(0, -1).join("/") : ""
  return { dir, base, parts }
}

function buildSectionTreeRows(
  section: FileSection,
  entries: readonly GitFileEntry[],
  collapsedDirs: ReadonlySet<string>,
): SidebarRow[] {
  const root: DirNode = { name: "", path: "", dirs: new Map(), files: [] }

  for (const entry of entries) {
    const { parts } = splitPath(entry.path)
    let curr = root
    for (let i = 0; i < parts.length - 1; i++) {
      const seg = parts[i]!
      const nextPath = curr.path ? `${curr.path}/${seg}` : seg
      let child = curr.dirs.get(seg)
      if (!child) {
        child = { name: seg, path: nextPath, dirs: new Map(), files: [] }
        curr.dirs.set(seg, child)
      }
      curr = child
    }
    curr.files.push(entry)
  }

  const rows: SidebarRow[] = []

  function compactDir(node: DirNode): DirNode {
    while (node.dirs.size === 1 && node.files.length === 0) {
      const onlyChild = node.dirs.values().next().value!
      node = {
        name: `${node.name}/${onlyChild.name}`,
        path: onlyChild.path,
        dirs: onlyChild.dirs,
        files: onlyChild.files,
      }
    }
    return node
  }

  function walk(node: DirNode, depth: number): void {
    const sortedDirs = Array.from(node.dirs.values()).sort((a, b) => a.name.localeCompare(b.name))
    for (const rawDir of sortedDirs) {
      const dir = compactDir(rawDir)
      const dirId = `dir:${section}:${dir.path}`
      const isCollapsed = collapsedDirs.has(`${section}:${dir.path}`) || collapsedDirs.has(dirId)
      rows.push({
        kind: "dir",
        id: dirId,
        section,
        dirPath: dir.path,
        name: dir.name,
        depth,
        collapsed: isCollapsed,
      })
      if (!isCollapsed) {
        walk(dir, depth + 1)
      }
    }

    const sortedFiles = [...node.files].sort((a, b) => a.path.localeCompare(b.path))
    for (const entry of sortedFiles) {
      const { dir, base } = splitPath(entry.path)
      rows.push({
        kind: "file",
        id: entry.id,
        entry,
        depth,
        displayName: base,
        dirLabel: dir,
      })
    }
  }

  walk(root, 0)
  return rows
}

export function buildSidebarRows(
  files: readonly GitFileEntry[],
  opts: {
    mode: DiffSource["mode"]
    viewMode: SidebarViewMode
    query: string
    collapsedSections: ReadonlySet<FileSection>
    collapsedDirs: ReadonlySet<string>
  },
): SidebarRow[] {
  const q = opts.query.trim().toLowerCase()
  const filtered = q
    ? files.filter(
        (f) => f.path.toLowerCase().includes(q) || (f.oldPath ? f.oldPath.toLowerCase().includes(q) : false),
      )
    : files

  const rows: SidebarRow[] = []
  const sections: readonly FileSection[] = opts.mode === "ref" ? ["changes"] : SECTION_ORDER

  for (const section of sections) {
    const sectionFiles =
      opts.mode === "ref" ? filtered : filtered.filter((f) => f.section === section)
    if (sectionFiles.length === 0) continue

    const collapsed = opts.collapsedSections.has(section)
    const label = opts.mode === "ref" ? "CHANGED FILES" : SECTION_META[section].label

    rows.push({
      kind: "section",
      id: `section:${section}`,
      section,
      label,
      count: sectionFiles.length,
      collapsed,
    })

    if (collapsed) continue

    if (opts.viewMode === "list") {
      const sorted = [...sectionFiles].sort((a, b) => a.path.localeCompare(b.path))
      for (const entry of sorted) {
        const { dir, base } = splitPath(entry.path)
        rows.push({
          kind: "file",
          id: entry.id,
          entry,
          depth: 0,
          displayName: base,
          dirLabel: dir,
        })
      }
    } else {
      rows.push(...buildSectionTreeRows(section, sectionFiles, opts.collapsedDirs))
    }
  }

  return rows
}

export function findNextSelectableIndex(
  rows: readonly SidebarRow[],
  currentIndex: number,
  delta: 1 | -1,
): number {
  if (rows.length === 0) return -1
  if (currentIndex < 0 || currentIndex >= rows.length) {
    return delta > 0 ? 0 : rows.length - 1
  }
  return Math.max(0, Math.min(rows.length - 1, currentIndex + delta))
}

export function truncateMiddle(text: string, maxWidth: number): string {
  if (maxWidth <= 0) return ""
  if (text.length <= maxWidth) return text
  if (maxWidth <= 3) return text.slice(0, maxWidth)
  const keep = maxWidth - 1
  const head = Math.ceil(keep / 2)
  const tail = Math.floor(keep / 2)
  return `${text.slice(0, head)}…${text.slice(text.length - tail)}`
}

export function computePatchStats(files: readonly GitFileEntry[]): {
  files: number
  additions: number
  deletions: number
} {
  let additions = 0
  let deletions = 0
  const uniquePaths = new Set<string>()
  for (const f of files) {
    uniquePaths.add(f.path)
    additions += f.additions
    deletions += f.deletions
  }
  return { files: uniquePaths.size, additions, deletions }
}

export interface DiffChunk {
  index: number
  scrollRow: number
  startRow: number
  endRow: number
  oldStart: number
  oldCount: number
  newStart: number
  newCount: number
  additions: number
  deletions: number
  patch: string
}

interface ParsedHunkLine {
  type: " " | "-" | "+" | "\\"
  text: string
  oldLine: number
  newLine: number
}

const HUNK_HEADER_RE = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/
const CHUNK_CONTEXT_LINES = 3

export function computeDiffChunks(
  patch: string,
  view: "split" | "unified" = "unified",
): DiffChunk[] {
  if (!patch) return []
  const rawLines = patch.split("\n")
  if (rawLines.length > 0 && rawLines[rawLines.length - 1] === "") {
    rawLines.pop()
  }

  const fileHeaders: string[] = []
  const hunks: ParsedHunkLine[][] = []
  let currentHunk: ParsedHunkLine[] | null = null
  let oldLine = 1
  let newLine = 1

  for (const line of rawLines) {
    const match = HUNK_HEADER_RE.exec(line)
    if (match) {
      oldLine = Number(match[1])
      newLine = Number(match[3])
      currentHunk = []
      hunks.push(currentHunk)
      continue
    }
    if (!currentHunk) {
      fileHeaders.push(line)
      continue
    }
    const ch = line[0]
    if (ch === " ") {
      currentHunk.push({ type: " ", text: line, oldLine, newLine })
      oldLine++
      newLine++
    } else if (ch === "-") {
      currentHunk.push({ type: "-", text: line, oldLine, newLine })
      oldLine++
    } else if (ch === "+") {
      currentHunk.push({ type: "+", text: line, oldLine, newLine })
      newLine++
    } else if (ch === "\\") {
      currentHunk.push({ type: "\\", text: line, oldLine, newLine })
    }
  }

  const chunks: DiffChunk[] = []
  let row = 0

  for (const hunkLines of hunks) {
    let i = 0
    while (i < hunkLines.length) {
      const entry = hunkLines[i]!
      if (entry.type === " ") {
        row++
        i++
        continue
      }
      if (entry.type === "\\") {
        i++
        continue
      }

      const blockStart = i
      const startRow = row
      let removes = 0
      let adds = 0
      while (i < hunkLines.length) {
        const cur = hunkLines[i]!
        if (cur.type === "-") {
          removes++
          i++
        } else if (cur.type === "+") {
          adds++
          i++
        } else if (cur.type === "\\") {
          i++
        } else {
          break
        }
      }
      const blockEnd = i - 1
      const rowSpan = view === "split" ? Math.max(removes, adds) : removes + adds
      const endRow = startRow + Math.max(0, rowSpan - 1)

      let ctxStart = blockStart
      let ctxBeforeCount = 0
      while (ctxStart > 0 && ctxBeforeCount < CHUNK_CONTEXT_LINES) {
        const prev = hunkLines[ctxStart - 1]!
        if (prev.type === " ") {
          ctxStart--
          ctxBeforeCount++
        } else if (prev.type === "\\") {
          ctxStart--
        } else {
          break
        }
      }
      while (ctxStart < blockStart && hunkLines[ctxStart]!.type === "\\") {
        ctxStart++
      }

      let ctxEnd = blockEnd
      let ctxAfterCount = 0
      while (ctxEnd + 1 < hunkLines.length && ctxAfterCount < CHUNK_CONTEXT_LINES) {
        const next = hunkLines[ctxEnd + 1]!
        if (next.type === " ") {
          ctxEnd++
          ctxAfterCount++
        } else if (next.type === "\\") {
          ctxEnd++
        } else {
          break
        }
      }
      if (ctxEnd + 1 < hunkLines.length && hunkLines[ctxEnd + 1]!.type === "\\") {
        ctxEnd++
      }

      const slice = hunkLines.slice(ctxStart, ctxEnd + 1)
      let oldCount = 0
      let newCount = 0
      for (const s of slice) {
        if (s.type === " " || s.type === "-") oldCount++
        if (s.type === " " || s.type === "+") newCount++
      }
      const first = slice[0]!
      const chunkOldStart = oldCount === 0 ? Math.max(0, first.oldLine - 1) : first.oldLine
      const chunkNewStart = newCount === 0 ? Math.max(0, first.newLine - 1) : first.newLine
      const chunkPatch = [
        ...fileHeaders,
        `@@ -${chunkOldStart},${oldCount} +${chunkNewStart},${newCount} @@`,
        ...slice.map((s) => s.text),
        "",
      ].join("\n")

      chunks.push({
        index: chunks.length,
        scrollRow: Math.max(0, startRow - 2),
        startRow,
        endRow,
        oldStart: chunkOldStart,
        oldCount,
        newStart: chunkNewStart,
        newCount,
        additions: adds,
        deletions: removes,
        patch: chunkPatch,
      })

      row += rowSpan
    }
  }

  return chunks
}

export function findChunkAtRow(
  chunks: readonly DiffChunk[],
  row: number,
): DiffChunk | undefined {
  if (chunks.length === 0) return undefined
  let best: DiffChunk | undefined
  let bestDist = Infinity
  for (const chunk of chunks) {
    if (row >= chunk.startRow && row <= chunk.endRow) {
      return chunk
    }
    const dist = Math.min(Math.abs(row - chunk.startRow), Math.abs(row - chunk.endRow))
    if (dist < bestDist) {
      bestDist = dist
      best = chunk
    }
  }
  return best
}

export function computeHunkOffsets(
  patch: string,
  view: "split" | "unified" = "unified",
): number[] {
  return computeDiffChunks(patch, view).map((c) => c.scrollRow)
}

export function countHunks(patch: string): number {
  return computeDiffChunks(patch, "unified").length
}
