import type { DiffSource, FileSection, GitFileEntry } from "../git/types"
import type { SidebarRow, SidebarViewMode } from "./types"

export const SECTION_META: Record<FileSection, { label: string; badge: string }> = {
  conflicts: { label: "MERGE CHANGES", badge: "CONFLICT" },
  staged: { label: "STAGED CHANGES", badge: "STAGED" },
  changes: { label: "CHANGES", badge: "WORKING" },
  untracked: { label: "UNTRACKED", badge: "UNTRACKED" },
}

const SECTION_ORDER: readonly FileSection[] = ["conflicts", "staged", "changes", "untracked"]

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
