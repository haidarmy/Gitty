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

export function countHunks(patch: string): number {
  if (!patch) return 0
  const matches = patch.match(/^@@ /gm)
  return matches ? matches.length : 0
}
