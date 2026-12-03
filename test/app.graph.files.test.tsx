import { MouseButtons } from "@opentui/core/testing"
import { testRender } from "@opentui/react/test-utils"
import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { App } from "../src/App"
import { execGit, resolveRepo } from "../src/git/exec"
import { cleanupTestHarness, footerLine, tempDirs, useTestConfig, waitForUi } from "./helpers"

afterEach(cleanupTestHarness)

async function createRepo() {
  const dir = mkdtempSync(join(tmpdir(), "gitty-ui-graph-files-"))
  tempDirs.push(dir)
  const run = (...args: string[]) => execGit(dir, args, { readonly: false })
  await run("init", "-b", "main")
  await run("config", "user.email", "test@example.com")
  await run("config", "user.name", "Gitty Graph Files Test")
  writeFileSync(join(dir, "base.txt"), "base\n")
  await run("add", "base.txt")
  await run("commit", "-m", "initial")
  writeFileSync(join(dir, "payload.txt"), "payload-line\n")
  writeFileSync(join(dir, "base.txt"), "base changed\n")
  await run("add", "payload.txt", "base.txt")
  await run("commit", "-m", "Second change")
  return resolveRepo(dir)
}

const rowOf = (frame: string, text: string, from = 0) =>
  frame.split("\n").findIndex((line, index) => index >= from && line.includes(text))

describe("Commit graph files", () => {
  test("a commit expands into its files while the list keeps showing the working tree", async () => {
    useTestConfig({ commitGraphLayout: "sidebar" })
    const repo = await createRepo()
    writeFileSync(join(repo.root, "local.txt"), "local-line\n")
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 40 })
    try {
      await waitForUi(setup, (f) => f.includes("▸ Graph") && f.includes("local.txt"))
      setup.mockInput.pressKey("g", { ctrl: true })
      const open = await waitForUi(setup, (f) => f.includes("▾ Graph") && f.includes("Second change"))
      const y = rowOf(open, "Second change", rowOf(open, "▾ Graph"))
      await setup.mockMouse.click(open.split("\n")[y]!.indexOf("Second change"), y, MouseButtons.LEFT)

      // Files are listed under the commit, not in a "Files in" panel above.
      const viewing = await waitForUi(setup, (f) => f.includes("payload.txt") && f.includes("base changed"))
      expect(viewing).not.toContain("Files in")
      expect(viewing).not.toContain("↩")
      expect(footerLine(viewing)).toContain("Second change")
      expect(rowOf(viewing, "local.txt")).toBeLessThan(rowOf(viewing, "▾ Graph"))
      const graphAt = rowOf(viewing, "▾ Graph")
      expect(rowOf(viewing, "payload.txt", graphAt)).toBeGreaterThan(graphAt)

      // Files under a commit have no context menu of their own.
      const fileY = rowOf(viewing, "payload.txt", graphAt)
      await setup.mockMouse.click(viewing.split("\n")[fileY]!.indexOf("payload.txt"), fileY, MouseButtons.RIGHT)
      await setup.renderOnce()
      expect(setup.captureCharFrame()).not.toContain("Copy commit hash")

      // Picking a working file leaves the commit.
      const localY = rowOf(viewing, "local.txt")
      await setup.mockMouse.click(viewing.split("\n")[localY]!.indexOf("local.txt"), localY, MouseButtons.LEFT)
      await waitForUi(setup, (f) => f.includes("local-line") && !footerLine(f).includes("Second change"))
    } finally {
      await setup.dispose()
    }
  })
})
