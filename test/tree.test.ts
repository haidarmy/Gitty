import { describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { filterCommands } from "../src/components/overlays/CommandPalette"
import { detectNerdFontSupport, resolveNerdIcons } from "../src/icons"
import { getTheme } from "../src/theme"
import type { GitFileEntry } from "../src/git/types"
import { buildSidebarRows, findNextSelectableIndex } from "../src/tree/rows"
import { computePatchStats, truncateMiddle } from "../src/tree/text"
import {
  computeDiffChunks,
  computeHunkOffsets,
  countHunks,
  findChunkAtRow,
} from "../src/tree/chunks"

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

    const fullFilePatch = [
      "--- a/foo.ts",
      "+++ b/foo.ts",
      "@@ -1,8 +1,8 @@",
      " line1",
      " line2",
      " line3",
      "-old4",
      "+new4",
      " line5",
      " line6",
      " line7",
      "-old8",
      "+new8",
    ].join("\n")
    expect(countHunks(fullFilePatch)).toBe(2)
    expect(computeHunkOffsets(fullFilePatch, "split")).toEqual([1, 5])
  })

  test("computeDiffChunks extracts standalone chunk patches and row bounds", () => {
    const fullPatch = [
      "diff --git a/multi.ts b/multi.ts",
      "index 1111111..2222222 100644",
      "--- a/multi.ts",
      "+++ b/multi.ts",
      "@@ -1,10 +1,11 @@",
      "+topAdded",
      " line1",
      " line2",
      " line3",
      " line4",
      " line5",
      " line6",
      "-old7",
      "+new7",
      "+extra8",
      " line8",
      " line9",
      " line10",
    ].join("\n")

    const splitChunks = computeDiffChunks(fullPatch, "split")
    expect(splitChunks).toHaveLength(2)
    expect(splitChunks[0]!.startRow).toBe(0)
    expect(splitChunks[0]!.endRow).toBe(0)
    expect(splitChunks[0]!.additions).toBe(1)
    expect(splitChunks[0]!.deletions).toBe(0)
    expect(splitChunks[0]!.patch).toContain("@@ -1,3 +1,4 @@")
    expect(splitChunks[0]!.patch).not.toContain("+extra8")

    expect(splitChunks[1]!.startRow).toBe(7)
    expect(splitChunks[1]!.endRow).toBe(8)
    expect(splitChunks[1]!.patch).toContain("@@ -4,7 +5,8 @@")
    expect(splitChunks[1]!.patch).not.toContain("+topAdded")

    expect(findChunkAtRow(splitChunks, 0)?.index).toBe(0)
    expect(findChunkAtRow(splitChunks, 8)?.index).toBe(1)

    const unifiedChunks = computeDiffChunks(fullPatch, "unified")
    expect(unifiedChunks[1]!.startRow).toBe(7)
    expect(unifiedChunks[1]!.endRow).toBe(9)
  })

  test("detectNerdFontSupport and resolveNerdIcons isolate terminal support on macOS", () => {
    const fakeHome = mkdtempSync(join(tmpdir(), "gitty-icons-test-"))
    try {
      const fontsDir = join(fakeHome, "Library", "Fonts")
      const prefsDir = join(fakeHome, "Library", "Preferences")
      mkdirSync(fontsDir, { recursive: true })
      mkdirSync(prefsDir, { recursive: true })
      // Even with a Nerd Font installed in ~/Library/Fonts, Apple_Terminal using SFMono must be false
      writeFileSync(join(fontsDir, "JetBrainsMonoNerdFont-Regular.ttf"), "")
      writeFileSync(join(prefsDir, "com.apple.Terminal.plist"), "bplist00...SFMono-Regular...")

      const newTermEnv = { TERM_PROGRAM: "brand-new-term", TERM: "xterm-256color" }
      const appleTermEnv = { TERM_PROGRAM: "Apple_Terminal", TERM: "xterm-256color" }

      expect(detectNerdFontSupport(newTermEnv, "darwin", fakeHome)).toBe(true)
      expect(detectNerdFontSupport(appleTermEnv, "darwin", fakeHome)).toBe(false)

      // Unsupported terminal always resolves false even if config saved true, and hides toggle-icons
      const config = { nerdIconsByTerm: { apple_terminal: true, "brand-new-term": false } }
      expect(resolveNerdIcons(config, appleTermEnv, "darwin", fakeHome)).toBe(false)
      expect(resolveNerdIcons(config, newTermEnv, "darwin", fakeHome)).toBe(false)
      expect(filterCommands("", false).some((c) => c.id === "toggle-icons")).toBe(false)
      expect(filterCommands("", true).some((c) => c.id === "toggle-icons")).toBe(true)
      // Configuring a Nerd Font in Apple_Terminal preferences enables it
      writeFileSync(
        join(prefsDir, "com.apple.Terminal.plist"),
        "bplist00...JetBrainsMonoNF-Regular...",
      )
      expect(detectNerdFontSupport(appleTermEnv, "darwin", fakeHome)).toBe(true)
    } finally {
      rmSync(fakeHome, { recursive: true, force: true })
    }
  })

  test("getTheme ensures readable diffLineNumber contrast against diffContextBg", () => {
    const tokyoDark = getTheme("tokyonight", "dark")
    expect(tokyoDark.diffLineNumber).not.toBe("#222436")
    expect(tokyoDark.diffLineNumber).toBe(tokyoDark.textMuted)
  })
})
