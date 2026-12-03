import { MouseButtons } from "@opentui/core/testing"
import { testRender } from "@opentui/react/test-utils"
import { afterEach, describe, expect, test } from "bun:test"
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { App } from "../src/App"
import { execGit, resolveRepo } from "../src/git/exec"
import { loadStashes } from "../src/git/stash"
import { cleanupTestHarness, inSection, inWorkingMode, isHighlighted, tempDirs, useTestConfig, waitForUi } from "./helpers"

afterEach(() => {
  delete process.env.GITTY_CONFIG_PATH
  return cleanupTestHarness()
})

async function createStashRepo() {
  const dir = mkdtempSync(join(tmpdir(), "gitty-ui-stash-side-"))
  tempDirs.push(dir)
  await execGit(dir, ["init", "-b", "main"], { readonly: false })
  await execGit(dir, ["config", "user.email", "test@example.com"], { readonly: false })
  await execGit(dir, ["config", "user.name", "Gitty UI Stash Sidebar Test"], { readonly: false })
  writeFileSync(join(dir, "alpha.ts"), "export const alpha = 1\n")
  await execGit(dir, ["add", "."], { readonly: false })
  await execGit(dir, ["commit", "-m", "initial"], { readonly: false })
  writeFileSync(join(dir, "alpha.ts"), "export const alpha = 42\n")
  writeFileSync(join(dir, "extra.ts"), "export const extra = 'stashed'\n")
  await execGit(dir, ["stash", "push", "-u", "-m", "feature-wip"], { readonly: false })
  writeFileSync(join(dir, "alpha.ts"), "export const alpha = 99\n")
  await execGit(dir, ["stash", "push", "-m", "hotfix-wip"], { readonly: false })
  return resolveRepo(dir)
}

const rowOf = (frame: string, text: string) => frame.split("\n").findIndex((line) => line.includes(text))

describe("Stash sidebar section", () => {
  test("opens under the file list, keeps its search, views and runs actions with single keys", async () => {
    const repo = await createStashRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 40 })
    try {
      const initial = await waitForUi(setup, (f) => f.includes("z stashes"))
      expect(initial).toContain("▸ Stashes")

      setup.mockInput.pressKey("z")
      const open = await waitForUi(setup, (f) => f.includes("▾ Stashes") && f.includes("hotfix-wip") && f.includes("feature-wip"))
      // No popup: the diff pane is still there, and the section is below the file list.
      expect(open).not.toContain("esc close")
      expect(rowOf(open, "▾ Stashes")).toBeGreaterThan(rowOf(open, "Changes"))
      expect(open).toContain("Stashes")
      expect(open.split("\n").at(-2)).toContain("a apply")

      setup.mockInput.pressKey("/")
      await setup.renderOnce()
      await setup.mockInput.typeText("feature")
      await waitForUi(setup, (f) => f.includes("feature-wip") && !f.includes("hotfix-wip"))
      setup.mockInput.pressEnter()
      await setup.renderOnce()
      setup.mockInput.pressEnter()
      const viewing = await waitForUi(setup, (f) => inSection(f, "stash") && f.includes("alpha = 42"))
      expect(viewing).toContain("▾ Stashes")

      // Focus is still on the section, so letters act on the selected stash.
      setup.mockInput.pressKey("p")
      // The search is kept, and the popped stash no longer matches it.
      const popped = await waitForUi(setup, (f) => f.includes("Popped stash@{1}") && f.includes("No matching stashes"))
      expect(inWorkingMode(popped)).toBe(true)
      setup.mockInput.pressKey("/")
      await setup.renderOnce()
      setup.mockInput.pressEscape()
      await waitForUi(setup, (f) => f.includes("hotfix-wip") && !f.includes("/ feature"))
      expect(readFileSync(join(repo.root, "extra.ts"), "utf8")).toContain("stashed")
      expect(existsSync(join(repo.root, "extra.ts"))).toBe(true)
      expect(await loadStashes(repo.root)).toHaveLength(1)

      // Drop asks first.
      setup.mockInput.pressKey("d")
      await waitForUi(setup, (f) => f.includes("Drop stash@{0}?"))
      setup.mockInput.pressKey("y")
      await waitForUi(setup, (f) => f.includes("Dropped stash@{0}") && f.includes("No stashes"))
      expect(await loadStashes(repo.root)).toHaveLength(0)

      // z closes the section again.
      setup.mockInput.pressKey("z")
      await waitForUi(setup, (f) => f.includes("▸ Stashes") && !f.includes("No stashes"))
    } finally {
      await setup.dispose()
    }
  })

  test("Tab reaches the section, the rule shows a resize arrow on hover, and the layout can be switched", async () => {
    const repo = await createStashRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 40 })
    try {
      await waitForUi(setup, (f) => f.includes("z stashes"))
      setup.mockInput.pressKey("z")
      const open = await waitForUi(setup, (f) => f.includes("▾ Stashes") && f.includes("hotfix-wip"))
      const header = rowOf(open, "▾ Stashes")

      setup.mockInput.pressEscape()
      await waitForUi(setup, () => isHighlighted(setup, 1, "Files"))
      setup.mockInput.pressTab()
      await waitForUi(setup, (f) => isHighlighted(setup, rowOf(f, "▾ Stashes"), "Stashes"))
      setup.mockInput.pressTab()
      // The diff has focus once neither sidebar title is highlighted.
      await waitForUi(setup, (f) => !isHighlighted(setup, 1, "Files") && !isHighlighted(setup, rowOf(f, "▾ Stashes"), "Stashes"))

      expect(open).not.toContain("⇕")
      await setup.mockMouse.moveTo(5, header - 1)
      await waitForUi(setup, (f) => f.split("\n")[header - 1]!.includes("⇕"))
      await setup.mockMouse.drag(5, header - 1, 5, header - 6)
      await waitForUi(setup, (f) => rowOf(f, "▾ Stashes") === header - 5)

      // The palette switches layouts: z then opens a modal, and the choice is saved.
      setup.mockInput.pressKey("?")
      await waitForUi(setup, (f) => f.includes("Commands"))
      await setup.mockInput.typeText("settings")
      await waitForUi(setup, (f) => f.includes("Open settings"))
      setup.mockInput.pressEnter()
      await waitForUi(setup, (f) => f.includes("Stashes (sidebar / modal)"))
      await setup.mockInput.typeText("stashes")
      await waitForUi(setup, (f) => !f.includes("Commit graph (sidebar"))
      setup.mockInput.pressEnter()
      await waitForUi(setup, (f) => f.includes("Stash layout: modal") && f.includes("Stashes") && f.includes("a apply"))
    } finally {
      await setup.dispose()
    }
  })

  test("right-clicking a stash opens a context menu at the pointer, like the file and commit menus", async () => {
    const repo = await createStashRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 40 })
    const rightClickStash = async (ref: string) => {
      const lines = setup.captureCharFrame().split("\n")
      const y = lines.findIndex((line) => line.slice(0, 40).includes(ref))
      expect(y).toBeGreaterThan(0)
      const x = lines[y]!.indexOf(ref)
      await setup.mockMouse.click(x, y, MouseButtons.RIGHT)
      return { x, y }
    }
    try {
      await waitForUi(setup, (f) => f.includes("z stashes"))
      setup.mockInput.pressKey("z")
      await waitForUi(setup, (f) => f.includes("hotfix-wip") && f.includes("feature-wip"))

      // A small popup with the stash name and one key per action, and no search field.
      const { x, y } = await rightClickStash("stash@{1}")
      const menu = await waitForUi(setup, (f) => f.includes("Open all changes") && f.includes("Drop stash…"))
      const lines = menu.split("\n")
      const first = lines.findIndex((line) => line.includes("Open all changes"))
      expect(lines[first - 2]).toContain("stash@{1}")
      expect(lines[first]!.indexOf("Open all changes")).toBeGreaterThanOrEqual(x)
      expect(first).toBeGreaterThanOrEqual(y)
      expect(menu).not.toContain("Search")
      // Compact like the file menu, not stretched across the screen.
      expect(lines[first]!.trimEnd().length).toBeLessThanOrEqual(x + 40)
      expect(lines[first]!.trimEnd().endsWith("o")).toBe(true)
      expect(lines.find((line) => line.includes("Drop stash…"))!.trimEnd().endsWith("d")).toBe(true)

      // Esc closes the menu and leaves the section open.
      setup.mockInput.pressEscape()
      const closed = await waitForUi(setup, (f) => !f.includes("Open all changes"))
      expect(closed).toContain("▾ Stashes")

      // A shortcut runs its action: d asks before dropping, and Esc returns to the section.
      await rightClickStash("stash@{0}")
      await waitForUi(setup, (f) => f.includes("Drop stash…"))
      setup.mockInput.pressKey("d")
      await waitForUi(setup, (f) => f.includes("Drop stash@{0}?"))
      setup.mockInput.pressEscape()
      await waitForUi(setup, (f) => !f.includes("Drop stash@{0}?") && f.includes("▾ Stashes"))
      expect(await loadStashes(repo.root)).toHaveLength(2)

      // Down moves the highlight to Apply, and Enter runs it.
      await rightClickStash("stash@{1}")
      await waitForUi(setup, (f) => f.includes("Open all changes"))
      setup.mockInput.pressArrow("down")
      await setup.renderOnce()
      setup.mockInput.pressEnter()
      await waitForUi(setup, (f) => f.includes("Applied stash@{1}") && !f.includes("Open all changes"))
      expect(await loadStashes(repo.root)).toHaveLength(2)
    } finally {
      await setup.dispose()
    }
  })

  test("a viewed stash is named in the bottom bar while the list keeps showing the working tree", async () => {
    const repo = await createStashRepo()
    writeFileSync(join(repo.root, "local.txt"), "local-line\n")
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 40 })
    try {
      await waitForUi(setup, (f) => f.includes("z stashes") && f.includes("local.txt"))
      setup.mockInput.pressKey("z")
      await waitForUi(setup, (f) => f.includes("hotfix-wip"))
      const lines = setup.captureCharFrame().split("\n")
      const y = lines.findIndex((line) => line.slice(0, 40).includes("stash@{0}"))
      await setup.mockMouse.click(lines[y]!.indexOf("stash@{0}"), y, MouseButtons.RIGHT)
      await waitForUi(setup, (f) => f.includes("Open all changes"))
      setup.mockInput.pressKey("o")

      const viewing = await waitForUi(setup, (f) => inSection(f, "stash") && f.includes("alpha = 99"))
      expect(viewing).toContain("local.txt")
      expect(viewing).not.toContain("Files in")
      expect(viewing).not.toContain("↩")

      // Picking a working file leaves the stash.
      const row = viewing.split("\n").findIndex((line) => line.slice(0, 40).includes("local.txt"))
      await setup.mockMouse.click(viewing.split("\n")[row]!.indexOf("local.txt"), row, MouseButtons.LEFT)
      await waitForUi(setup, (f) => !inSection(f, "stash") && f.includes("local-line"))
    } finally {
      await setup.dispose()
    }
  })

  test("an expanded stash lists its files itself, so the Files panel stays out of the way", async () => {
    const repo = await createStashRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 40 })
    try {
      await waitForUi(setup, (f) => f.includes("z stashes"))
      setup.mockInput.pressKey("z")
      const open = await waitForUi(setup, (f) => f.includes("hotfix-wip") && f.includes("feature-wip"))
      const lines = open.split("\n")
      const y = lines.findIndex((line) => line.includes("feature-wip"))
      await setup.mockMouse.click(lines[y]!.indexOf("feature-wip"), y, MouseButtons.LEFT)
      const expanded = await waitForUi(setup, (f) => f.includes("extra.ts") && f.includes("▾ stash@{1}"))
      const fileY = expanded.split("\n").findIndex((line, index) => index > y && line.includes("extra.ts"))
      await setup.mockMouse.click(expanded.split("\n")[fileY]!.indexOf("extra.ts"), fileY, MouseButtons.LEFT)
      const viewing = await waitForUi(setup, (f) => f.includes("stashed"))
      expect(viewing).not.toContain("Files in")
    } finally {
      await setup.dispose()
    }
  })

  test("the saved layout decides where z opens", async () => {
    useTestConfig({ stashLayout: "modal" })
    const repo = await createStashRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 40 })
    try {
      await waitForUi(setup, (f) => f.includes("z stashes"))
      setup.mockInput.pressKey("z")
      const frame = await waitForUi(setup, (f) => f.includes("a apply") && f.includes("hotfix-wip"))
      expect(frame).not.toContain("▾ Stashes")
    } finally {
      await setup.dispose()
    }
  })
})
