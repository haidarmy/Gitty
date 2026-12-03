import { MouseButtons } from "@opentui/core/testing"
import { testRender } from "@opentui/react/test-utils"
import { afterEach, describe, expect, test } from "bun:test"
import { App } from "../src/App"
import { execGit } from "../src/git/exec"
import { getTheme, THEME_NAMES } from "../src/theme"
import { adjacentFile, buildSidebarRows } from "../src/tree/rows"
import { fitStatusBar, hintWidth } from "../src/tree/statusBar"
import { terminalTitle } from "../src/hooks/useTerminalTitle"
import { sourceHint } from "../src/tree/text"
import type { GitFileEntry } from "../src/git/types"
import { cleanupTestHarness, createSampleRepo, footerLine, inSection, sidebarRow, waitForUi } from "./helpers"

afterEach(cleanupTestHarness)

const entry = (path: string, section: GitFileEntry["section"]): GitFileEntry => ({
  id: `${section}:${path}`, path, section, status: "M", additions: 1, deletions: 0, binary: false,
})

test("adjacentFile skips section titles and folders and stops at both ends", () => {
  const files = [entry("src/a.ts", "staged"), entry("lib/b.ts", "changes")]
  const rows = buildSidebarRows(files, {
    mode: "working", viewMode: "tree", query: "", collapsedSections: new Set(), collapsedDirs: new Set(),
  })
  expect(adjacentFile(rows, "staged:src/a.ts", 1)?.path).toBe("lib/b.ts")
  expect(adjacentFile(rows, "changes:lib/b.ts", -1)?.path).toBe("src/a.ts")
  expect(adjacentFile(rows, "changes:lib/b.ts", 1)).toBeUndefined()
  expect(adjacentFile(rows, "staged:src/a.ts", -1)).toBeUndefined()
  expect(adjacentFile(rows, undefined, 1)).toBeUndefined()
})

test("every theme keeps the page, panels, inputs and selection apart, since there are no borders", () => {
  for (const name of THEME_NAMES) {
    for (const mode of ["dark", "light"] as const) {
      const t = getTheme(name, mode)
      const surfaces = [t.background, t.backgroundPanel, t.backgroundElement, t.backgroundActive]
      expect(`${name} ${mode} ${new Set(surfaces).size}`).toBe(`${name} ${mode} 4`)
    }
  }
})

test("the bottom bar drops hints first, and always keeps the state", () => {
  const hints = [{ keyName: "?", label: "commands" }, { keyName: "q", label: "quit" }]
  const fit = (width: number) =>
    fitStatusBar({ width, repo: "my-repo", branch: "main", state: "merging feature", fixedWidth: 13, hints })
  expect(fit(120)).toMatchObject({ repo: "my-repo", branch: "main", hintCount: 2 })
  // Hints go before the branch does, but the first one (how to open the commands) and the state stay.
  expect(fit(52)).toMatchObject({ repo: "my-repo", branch: "", state: "merging feature", hintCount: 1 })

  // A long commit label takes the room the others leave, with a gap before the hints.
  const long = fitStatusBar({ width: 140, repo: "my-repo", branch: "main", state: `43c38b1 ${"refactor ".repeat(20)}`, fixedWidth: 0, hints })
  expect(long.state.length).toBeGreaterThan(40)
  expect(long.state.endsWith("…")).toBe(true)
  expect(long).toMatchObject({ repo: "my-repo", branch: "main", hintCount: 2 })
  const used = "my-repo".length + "main".length + long.state.length + hints.reduce((sum, h) => sum + hintWidth(h), 0)
  expect(140 - used).toBeGreaterThanOrEqual(2 * (2 + hints.length))

  // A commit name is a hint: it takes the room of the key hints too, and shows in full when it fits.
  const subject = "67466f6 refactor(task/BRIMO300-29695-dashboard-v2-s38-integration): centralize types"
  const asHint = fitStatusBar({ width: 140, repo: "brimod-monorepo", branch: "release/s38-3.10.0", state: subject, fixedWidth: 0, hints, stateIsHint: true })
  expect(asHint).toMatchObject({ hintCount: 0, state: subject })
  const tight = fitStatusBar({ width: 100, repo: "brimod-monorepo", branch: "release/s38-3.10.0", state: subject, fixedWidth: 0, hints, stateIsHint: true })
  expect(tight.hintCount).toBe(0)
  expect(tight.state.endsWith("…")).toBe(true)
  expect(tight.repo.length + tight.branch.length + tight.state.length + 6).toBeLessThanOrEqual(100)

  // A short label shows in full.
  expect(fitStatusBar({ width: 140, repo: "r", branch: "b", state: "eeba2be second", fixedWidth: 0, hints }).state).toBe("eeba2be second")
  expect(fit(30)).toMatchObject({ branch: "", state: "merging feature", hintCount: 1 })
})

describe("layout", () => {
  test("the header arrows switch files and stop at the ends", async () => {
    const repo = await createSampleRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 32 })
    const clickArrow = async (arrow: string) => {
      const x = setup.captureCharFrame().split("\n")[1]!.lastIndexOf(arrow)
      expect(x).toBeGreaterThan(0)
      await setup.mockMouse.click(x, 1, MouseButtons.LEFT)
    }
    try {
      await waitForUi(setup, (f) => inSection(f, "staged") && f.includes("alpha = 2"))
      await clickArrow("←")
      await setup.renderOnce()
      expect(inSection(setup.captureCharFrame(), "staged")).toBe(true)
      await clickArrow("→")
      await waitForUi(setup, (f) => inSection(f, "working") && f.includes("beta = 'new'"))
      await clickArrow("→")
      await waitForUi(setup, (f) => inSection(f, "untracked") && f.includes("gamma = true"))
      await clickArrow("←")
      await waitForUi(setup, (f) => inSection(f, "working") && f.includes("beta = 'new'"))
    } finally {
      await setup.dispose()
    }
  })

  test("an 80x24 screen shows every block without overlap", async () => {
    const repo = await createSampleRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 80, height: 24 })
    try {
      const frame = await waitForUi(setup, (f) => f.includes("alpha = 2") && f.includes("gamma.ts"))
      const order = ["Files", "Commit message", "Commit 1 staged", "Staged 1", "alpha.ts", "beta.ts", "gamma.ts", "Graph", "Stashes"]
      const rows = order.map((text) => sidebarRow(frame, text, 24))
      expect(rows).toEqual([...rows].sort((a, b) => a - b))
      expect(new Set(rows).size).toBe(order.length)
      expect(footerLine(frame)).not.toContain("working")
    } finally {
      await setup.dispose()
    }
  })

  test("narrow terminals keep the commands hint, and messages never run into the left text", async () => {
    const repo = await createSampleRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 60, height: 16 })
    try {
      const frame = await waitForUi(setup, (f) => f.includes("files"))
      expect(footerLine(frame)).toContain("? commands")
      await waitForUi(setup, (f) => f.includes("files"))
      await Bun.sleep(100)
      setup.mockInput.pressKey("U")
      await waitForUi(setup, (f) => footerLine(f).includes("Unstaged all changes"))
    } finally {
      await setup.dispose()
    }
  })

  test("stage all and unstage all say so when there is nothing to do", async () => {
    const repo = await createSampleRepo()
    await execGit(repo.root, ["add", "."], { readonly: false })
    await execGit(repo.root, ["commit", "-m", "all"], { readonly: false })
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 120, height: 30 })
    try {
      await waitForUi(setup, (f) => f.includes("Working tree clean"))
      setup.mockInput.pressKey("S")
      await waitForUi(setup, (f) => footerLine(f).includes("Nothing to stage"))
      setup.mockInput.pressKey("U")
      await waitForUi(setup, (f) => footerLine(f).includes("Nothing to unstage"))
      setup.mockInput.pressKey("s")
      await waitForUi(setup, (f) => footerLine(f).includes("No file selected"))
    } finally {
      await setup.dispose()
    }
  })
})

test("the hover hint leaves out the hash, which the title already shows", () => {
  const commit = (label: string) => ({ mode: "ref" as const, ref: "abc1234", range: "abc1234", label, kind: "commit" as const })
  expect(sourceHint(commit("abc1234 refactor(task): centralize types"))).toBe("refactor(task): centralize types")
  expect(sourceHint(commit("abc1234 ↔ working tree"))).toBe("abc1234 ↔ working tree")
  expect(sourceHint({ mode: "stash", ref: "stash@{0}", oid: "x", label: "stash@{0}: On main: wip" })).toBe("stash@{0}: On main: wip")
  expect(sourceHint({ mode: "working" })).toBeUndefined()
})

test("the terminal title is short: the app and the repository", () => {
  expect(terminalTitle("brimod-monorepo/android")).toBe("Gitty · brimod-monorepo/android")
  expect(terminalTitle("")).toBe("Gitty")
})
