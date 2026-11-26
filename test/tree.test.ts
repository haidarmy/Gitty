import { describe, expect, test } from "bun:test"
import type { GitFileEntry } from "../src/git"
import {
  buildSidebarRows,
  computePatchStats,
  countHunks,
  findNextSelectableIndex,
  truncateMiddle,
} from "../src/tree"

const SAMPLE_FILES: GitFileEntry[] = [
  {
    id: "changes:src/a/b/deep.ts",
    path: "src/a/b/deep.ts",
    section: "changes",
    status: "M",
    additions: 10,
    deletions: 2,
    binary: false,
  },
  {
    id: "staged:README.md",
    path: "README.md",
    section: "staged",
    status: "M",
    additions: 4,
    deletions: 1,
    binary: false,
  },
  {
    id: "untracked:notes.txt",
    path: "notes.txt",
    section: "untracked",
    status: "?",
    additions: 7,
    deletions: 0,
    binary: false,
  },
]

describe("buildSidebarRows", () => {
  test("groups sections in order staged -> changes -> untracked and compacts single-child dirs", () => {
    const rows = buildSidebarRows(SAMPLE_FILES, {
      mode: "working",
      viewMode: "tree",
      query: "",
      collapsedSections: new Set(),
      collapsedDirs: new Set(),
    })

    expect(rows.map((r) => r.id)).toEqual([
      "section:staged",
      "staged:README.md",
      "section:changes",
      "dir:changes:src/a/b",
      "changes:src/a/b/deep.ts",
      "section:untracked",
      "untracked:notes.txt",
    ])

    const dirRow = rows.find((r) => r.kind === "dir")
    expect(dirRow?.kind === "dir" && dirRow.name).toBe("src/a/b")
    const deepFile = rows.find((r) => r.id === "changes:src/a/b/deep.ts")
    expect(deepFile?.kind === "file" && deepFile.depth).toBe(1)
  })

  test("omits empty sections and filters case-insensitively", () => {
    const rows = buildSidebarRows(SAMPLE_FILES, {
      mode: "working",
      viewMode: "tree",
      query: "DEEP",
      collapsedSections: new Set(),
      collapsedDirs: new Set(),
    })

    expect(rows.map((r) => r.id)).toEqual([
      "section:changes",
      "dir:changes:src/a/b",
      "changes:src/a/b/deep.ts",
    ])
  })

  test("hides descendants when a directory or section is collapsed", () => {
    const dirCollapsed = buildSidebarRows(SAMPLE_FILES, {
      mode: "working",
      viewMode: "tree",
      query: "",
      collapsedSections: new Set(["untracked"]),
      collapsedDirs: new Set(["changes:src/a/b"]),
    })

    expect(dirCollapsed.map((r) => r.id)).toEqual([
      "section:staged",
      "staged:README.md",
      "section:changes",
      "dir:changes:src/a/b",
      "section:untracked",
    ])
  })

  test("renders flat list mode without directory rows", () => {
    const rows = buildSidebarRows(SAMPLE_FILES, {
      mode: "working",
      viewMode: "list",
      query: "",
      collapsedSections: new Set(),
      collapsedDirs: new Set(),
    })

    expect(rows.some((r) => r.kind === "dir")).toBe(false)
    const deepRow = rows.find((r) => r.id === "changes:src/a/b/deep.ts")
    expect(deepRow?.kind === "file" && deepRow.displayName).toBe("deep.ts")
    expect(deepRow?.kind === "file" && deepRow.dirLabel).toBe("src/a/b")
  })
})

describe("tree utilities", () => {
  test("findNextSelectableIndex clamps within bounds", () => {
    const rows = buildSidebarRows(SAMPLE_FILES, {
      mode: "working",
      viewMode: "list",
      query: "",
      collapsedSections: new Set(),
      collapsedDirs: new Set(),
    })
    expect(findNextSelectableIndex(rows, 0, -1)).toBe(0)
    expect(findNextSelectableIndex(rows, rows.length - 1, 1)).toBe(rows.length - 1)
    expect(findNextSelectableIndex(rows, 1, 1)).toBe(2)
  })

  test("truncateMiddle, computePatchStats, and countHunks", () => {
    expect(truncateMiddle("src/components/DiffPane.tsx", 12)).toBe("src/co…e.tsx")
    expect(computePatchStats(SAMPLE_FILES)).toEqual({
      files: 3,
      additions: 21,
      deletions: 3,
    })
    const samplePatch = [
      "--- a/foo.ts",
      "+++ b/foo.ts",
      "@@ -1,3 +1,4 @@",
      "+line1",
      "@@ -10,2 +11,3 @@",
      "+line2",
    ].join("\n")
    expect(countHunks(samplePatch)).toBe(2)
  })
})
