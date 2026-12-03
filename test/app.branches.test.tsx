import { MouseButtons } from "@opentui/core/testing"
import { testRender } from "@opentui/react/test-utils"
import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { App } from "../src/App"
import { execGit, resolveRepo } from "../src/git/exec"
import { cleanupTestHarness, footerLine, tempDirs, waitForUi } from "./helpers"

afterEach(cleanupTestHarness)

async function createRepo() {
  const dir = mkdtempSync(join(tmpdir(), "gitty-ui-branches-"))
  tempDirs.push(dir)
  const run = (...args: string[]) => execGit(dir, args, { readonly: false })
  await run("init", "-b", "main")
  await run("config", "user.email", "test@example.com")
  await run("config", "user.name", "Gitty UI Branch Test")
  writeFileSync(join(dir, "a.txt"), "one\n")
  await run("add", "a.txt")
  await run("commit", "-m", "initial")
  await run("branch", "feature-login")
  await run("branch", "hotfix")
  return { repo: await resolveRepo(dir), dir }
}

const branchNow = async (dir: string) => (await execGit(dir, ["branch", "--show-current"])).stdout.trim()

describe("branch picker", () => {
  test("B opens the picker, filters, and Enter switches branch", async () => {
    const { repo, dir } = await createRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 120, height: 32 })
    try {
      await waitForUi(setup, (f) => footerLine(f).includes("main"))
      setup.mockInput.pressKey("B")
      await waitForUi(setup, (f) => f.includes("Switch branch") && f.includes("feature-login") && f.includes("hotfix"))

      await setup.mockInput.typeText("login")
      await waitForUi(setup, (f) => f.includes("feature-login") && !f.includes("hotfix"))

      setup.mockInput.pressEnter()
      await waitForUi(setup, (f) => !f.includes("Switch branch") && footerLine(f).includes("feature-login"))
      expect(await branchNow(dir)).toBe("feature-login")

      // The picker marks the new branch as current when reopened.
      setup.mockInput.pressKey("B")
      const reopened = await waitForUi(setup, (f) => f.includes("Switch branch") && f.includes("hotfix") && f.includes("●"))
      const dotted = reopened.split("\n").find((line) => line.includes("●"))
      expect(dotted).toContain("feature-login")
    } finally {
      await setup.dispose()
    }
  })

  test("clicking the branch in the bottom bar opens the picker and Esc closes it without switching", async () => {
    const { repo, dir } = await createRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 120, height: 32 })
    try {
      const frame = await waitForUi(setup, (f) => footerLine(f).includes("main"))
      await setup.mockMouse.click(footerLine(frame).indexOf("main") + 1, 31, MouseButtons.LEFT)
      await waitForUi(setup, (f) => f.includes("Switch branch"))

      setup.mockInput.pressEscape()
      await waitForUi(setup, (f) => !f.includes("Switch branch"))
      expect(await branchNow(dir)).toBe("main")
    } finally {
      await setup.dispose()
    }
  })

  test("a failed switch shows git's error and stays on the branch", async () => {
    const { repo, dir } = await createRepo()
    const run = (...args: string[]) => execGit(dir, args, { readonly: false })
    await run("checkout", "hotfix")
    writeFileSync(join(dir, "a.txt"), "hotfix\n")
    await run("commit", "-am", "hotfix change")
    await run("checkout", "main")
    writeFileSync(join(dir, "a.txt"), "dirty\n")

    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 120, height: 32 })
    try {
      await waitForUi(setup, (f) => footerLine(f).includes("main"))
      setup.mockInput.pressKey("B")
      await waitForUi(setup, (f) => f.includes("feature-login"))
      await setup.mockInput.typeText("hotfix")
      await waitForUi(setup, (f) => !f.includes("feature-login"))
      setup.mockInput.pressEnter()
      await waitForUi(setup, (f) => /overwritten|local changes/i.test(f))
      expect(await branchNow(dir)).toBe("main")
    } finally {
      await setup.dispose()
    }
  })
})
