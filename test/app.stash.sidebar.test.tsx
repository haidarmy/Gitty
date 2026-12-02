import { testRender } from "@opentui/react/test-utils"
import { afterEach, describe, expect, test } from "bun:test"
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { App } from "../src/App"
import { execGit, resolveRepo } from "../src/git/exec"
import { loadStashes } from "../src/git/stash"
import { cleanupTestHarness, tempDirs, useTestConfig, waitForUi } from "./helpers"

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
      const initial = await waitForUi(setup, (f) => f.includes("[z] stashes"))
      expect(initial).toContain("▸ STASHES")

      setup.mockInput.pressKey("z")
      const open = await waitForUi(setup, (f) => f.includes("▾ STASHES") && f.includes("hotfix-wip") && f.includes("feature-wip"))
      // No popup: the diff pane is still there, and the section is below the file list.
      expect(open).not.toContain("[Esc] Close")
      expect(rowOf(open, "▾ STASHES")).toBeGreaterThan(rowOf(open, "CHANGES"))
      expect(open).toContain("STASHES")
      expect(open.split("\n").at(-2)).toContain("[Enter]open [a]apply")

      setup.mockInput.pressKey("/")
      await setup.renderOnce()
      await setup.mockInput.typeText("feature")
      await waitForUi(setup, (f) => f.includes("feature-wip") && !f.includes("hotfix-wip"))
      setup.mockInput.pressEnter()
      await setup.renderOnce()
      setup.mockInput.pressEnter()
      const viewing = await waitForUi(setup, (f) => f.includes("[STASH]") && f.includes("alpha = 42") && f.includes("extra.ts"))
      expect(viewing).toContain("▾ STASHES")

      // Focus is still on the section, so letters act on the selected stash.
      setup.mockInput.pressKey("p")
      // The search is kept, and the popped stash no longer matches it.
      const popped = await waitForUi(setup, (f) => f.includes("Popped stash@{1}") && f.includes("No matching stashes"))
      expect(popped).toContain("[working]")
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
      await waitForUi(setup, (f) => f.includes("▸ STASHES") && !f.includes("No stashes"))
    } finally {
      await setup.dispose()
    }
  })

  test("Tab reaches the section, the rule shows a resize arrow on hover, and the layout can be switched", async () => {
    const repo = await createStashRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 40 })
    try {
      await waitForUi(setup, (f) => f.includes("[z] stashes"))
      setup.mockInput.pressKey("z")
      const open = await waitForUi(setup, (f) => f.includes("▾ STASHES") && f.includes("hotfix-wip"))
      const header = rowOf(open, "▾ STASHES")

      setup.mockInput.pressEscape()
      await waitForUi(setup, (f) => f.includes("SIDEBAR"))
      setup.mockInput.pressTab()
      await waitForUi(setup, (f) => f.includes("STASHES") && f.split("\n").at(-2)!.includes("STASHES"))
      setup.mockInput.pressTab()
      await waitForUi(setup, (f) => f.split("\n").at(-2)!.trimEnd().endsWith("DIFF"))

      expect(open).not.toContain("⇕")
      await setup.mockMouse.moveTo(5, header - 1)
      await waitForUi(setup, (f) => f.split("\n")[header - 1]!.includes("⇕"))
      await setup.mockMouse.drag(5, header - 1, 5, header - 6)
      await waitForUi(setup, (f) => rowOf(f, "▾ STASHES") === header - 5)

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
      await waitForUi(setup, (f) => f.includes("Stash layout: modal") && f.includes("Stashes") && f.includes("[a] apply"))
    } finally {
      await setup.dispose()
    }
  })

  test("the saved layout decides where z opens", async () => {
    useTestConfig({ stashLayout: "modal" })
    const repo = await createStashRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 40 })
    try {
      await waitForUi(setup, (f) => f.includes("[z] stashes"))
      setup.mockInput.pressKey("z")
      const frame = await waitForUi(setup, (f) => f.includes("[a] apply") && f.includes("hotfix-wip"))
      expect(frame).not.toContain("▾ STASHES")
    } finally {
      await setup.dispose()
    }
  })
})
