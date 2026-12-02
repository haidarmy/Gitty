import type { DiffSource, FileSection, GitFileEntry, GitStashItem } from "../git/types"
import type { FileTreeNode, SidebarRow, SidebarViewMode, StashPickerRow } from "./types"

export const SECTION_META: Record<FileSection, { label: string }> = {
  conflicts: { label: "Merge changes" },
  staged: { label: "Staged" },
  changes: { label: "Changes" },
  untracked: { label: "Untracked" },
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

function buildFileTreeNodes(
  entries: readonly GitFileEntry[],
  isCollapsedDir: (dirPath: string) => boolean,
): FileTreeNode[] {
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

  const nodes: FileTreeNode[] = []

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

  function walk(node: DirNode, depth: number, parentDirPath?: string): void {
    const sortedDirs = Array.from(node.dirs.values()).sort((a, b) => a.name.localeCompare(b.name))
    for (const rawDir of sortedDirs) {
      const dir = compactDir(rawDir)
      const collapsed = isCollapsedDir(dir.path)
      nodes.push({
        kind: "dir",
        dirPath: dir.path,
        name: dir.name,
        depth,
        collapsed,
        parentDirPath,
      })
      if (!collapsed) {
        walk(dir, depth + 1, dir.path)
      }
    }

    const sortedFiles = [...node.files].sort((a, b) => a.path.localeCompare(b.path))
    for (const entry of sortedFiles) {
      const { dir, base } = splitPath(entry.path)
      nodes.push({
        kind: "file",
        entry,
        depth,
        displayName: base,
        dirLabel: dir,
        parentDirPath,
      })
    }
  }

  walk(root, 0)
  return nodes
}

function buildSectionTreeRows(
  section: FileSection,
  entries: readonly GitFileEntry[],
  collapsedDirs: ReadonlySet<string>,
): SidebarRow[] {
  return buildFileTreeNodes(
    entries,
    (dirPath) => collapsedDirs.has(`${section}:${dirPath}`) || collapsedDirs.has(`dir:${section}:${dirPath}`),
  ).map((node) =>
    node.kind === "dir"
      ? {
          kind: "dir",
          id: `dir:${section}:${node.dirPath}`,
          section,
          dirPath: node.dirPath,
          name: node.name,
          depth: node.depth,
          collapsed: node.collapsed,
        }
      : {
          kind: "file",
          id: node.entry.id,
          entry: node.entry,
          depth: node.depth,
          displayName: node.displayName,
          dirLabel: node.dirLabel,
        },
  )
}

export function buildStashPickerRows(
  stashes: readonly GitStashItem[],
  opts: {
    query: string
    expandedStashes: ReadonlySet<string>
    stashFilesByOid: Readonly<Record<string, readonly GitFileEntry[]>>
    loadingStashOids: ReadonlySet<string>
    collapsedDirs: ReadonlySet<string>
  },
): StashPickerRow[] {
  const q = opts.query.trim().toLowerCase()
  const rows: StashPickerRow[] = []

  for (const stash of stashes) {
    const stashId = `stash:${stash.oid}:${stash.ref}`
    const cached = opts.stashFilesByOid[stash.oid]
    const loading = opts.loadingStashOids.has(stash.oid)
    const expanded = opts.expandedStashes.has(stash.oid)
    const stashMatches =
      !q ||
      stash.ref.toLowerCase().includes(q) ||
      stash.message.toLowerCase().includes(q) ||
      stash.relTime.toLowerCase().includes(q)
    const matchingFiles =
      q && cached
        ? cached.filter(
            (f) => f.path.toLowerCase().includes(q) || (f.oldPath ? f.oldPath.toLowerCase().includes(q) : false),
          )
        : undefined

    let visibleEntries: readonly GitFileEntry[] | undefined
    if (q) {
      if (!stashMatches && (!expanded || !matchingFiles || matchingFiles.length === 0)) continue
      visibleEntries = matchingFiles && matchingFiles.length > 0 ? matchingFiles : stashMatches ? cached : undefined
    } else {
      visibleEntries = cached
    }

    rows.push({
      kind: "stash",
      id: stashId,
      stash,
      expanded,
      loading,
      fileCount: cached?.length,
    })

    if (!expanded) continue

    if (loading && !cached) {
      rows.push({
        kind: "status",
        id: `stash-status:${stash.oid}`,
        stash,
        text: "Loading files…",
        parentId: stashId,
      })
    } else if (visibleEntries && visibleEntries.length === 0) {
      rows.push({
        kind: "status",
        id: `stash-status:${stash.oid}`,
        stash,
        text: "No changed files",
        parentId: stashId,
      })
    } else if (visibleEntries) {
      const nodes = buildFileTreeNodes(visibleEntries, (dirPath) =>
        opts.collapsedDirs.has(`${stash.oid}:${dirPath}`),
      )
      for (const node of nodes) {
        const parentId = node.parentDirPath ? `stash-dir:${stash.oid}:${node.parentDirPath}` : stashId
        if (node.kind === "dir") {
          rows.push({
            kind: "dir",
            id: `stash-dir:${stash.oid}:${node.dirPath}`,
            stash,
            dirPath: node.dirPath,
            name: node.name,
            depth: node.depth + 1,
            collapsed: node.collapsed,
            parentId,
          })
        } else {
          rows.push({
            kind: "file",
            id: `stash-file:${stash.oid}:${node.entry.id}`,
            stash,
            entry: node.entry,
            depth: node.depth + 1,
            displayName: node.displayName,
            dirLabel: node.dirLabel,
            parentId,
          })
        }
      }
    }
  }

  return rows
}

export function buildSidebarRows(
  files: readonly GitFileEntry[],
  opts: {
    mode: DiffSource["mode"]
    /** Short name of the commit, branch or stash being viewed. */
    context?: string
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
  const isNonWorking = opts.mode !== "working"
  const sections: readonly FileSection[] = isNonWorking ? ["changes"] : SECTION_ORDER

  for (const section of sections) {
    const sectionFiles = isNonWorking ? filtered : filtered.filter((f) => f.section === section)
    if (sectionFiles.length === 0) continue

    const collapsed = opts.collapsedSections.has(section)
    const label = isNonWorking ? "Files in" : SECTION_META[section].label
    rows.push({
      kind: "section",
      id: `section:${section}`,
      section,
      label,
      context: isNonWorking ? opts.context : undefined,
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

/** The next or previous visible file, skipping folders and section titles. */
export function adjacentFile(
  rows: readonly SidebarRow[],
  activeId: string | undefined,
  delta: 1 | -1,
): GitFileEntry | undefined {
  const entries = rows.flatMap((row) => (row.kind === "file" ? [row.entry] : []))
  const index = entries.findIndex((entry) => entry.id === activeId)
  return index === -1 ? undefined : entries[index + delta]
}
