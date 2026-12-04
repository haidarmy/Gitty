import { MouseButtons } from "@opentui/core/testing"
import { testRender } from "@opentui/react/test-utils"
import { afterEach, describe, expect, test } from "bun:test"
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { App } from "../src/App"
import { execGit, resolveRepo } from "../src/git/exec"
import { loadStashes } from "../src/git/stash"
import { cleanupTestHarness, tempDirs, waitForUi } from "./helpers"

afterEach(cleanupTestHarness)

async function createRepo() {
  const dir = mkdtempSync(join(tmpdir(), "gitty-ui-row-actions-"))
  tempDirs.push(dir)
  const run = (...args: string[]) => execGit(dir, args, { readonly: false })
  await run("init", "-b", "main")
  await run("config", "user.email", "test@example.com")
  await run("config", "user.name", "Gitty Row Actions Test")
  writeFileSync(join(dir, "a.txt"), "a\n")
  writeFileSync(join(dir, "b.txt"), "b\n")
  await run("add", "a.txt", "b.txt")
  await run("commit", "-m", "initial")
  writeFileSync(join(dir, "a.txt"), "a staged\n")
  await run("add", "a.txt")
  writeFileSync(join(dir, "b.txt"), "b changed\n")
  writeFileSync(join(dir, "new.txt"), "new\n")
  return { repo: await resolveRepo(dir), dir }
}

const SIDEBAR = 40
const lines = (frame: string) => frame.split("\n")
const rowOf = (frame: string, text: string) => lines(frame).findIndex((l) => l.slice(0, SIDEBAR).includes(text))
const sidebarText = (frame: string, y: number) => lines(frame)[y]!.slice(0, SIDEBAR)

async function hover(setup: Awaited<ReturnType<typeof testRender>>, frame: string, text: string) {
  const y = rowOf(frame, text)
  await setup.mockMouse.moveTo(sidebarText(frame, y).indexOf(text), y)
  return y
}

async function clickGlyph(setup: Awaited<ReturnType<typeof testRender>>, frame: string, y: number, glyph: string) {
  await setup.mockMouse.click(sidebarText(frame, y).lastIndexOf(glyph), y, MouseButtons.LEFT)
}

describe("sidebar row actions", () => {
  test("a hovered file shows its actions and + stages it", async () => {
    const { repo } = await createRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 36 })
    try {
      const frame = await waitForUi(setup, (f) => f.includes("new.txt") && f.includes("Untracked"))
      const y = await hover(setup, frame, "new.txt")
      const hovered = await waitForUi(setup, (f) => sidebarText(f, y).includes("↺"))
      expect(sidebarText(hovered, y)).toContain("+")

      await clickGlyph(setup, hovered, y, "+")
      await waitForUi(setup, (f) => f.includes("Staged new.txt"))
    } finally {
      await setup.dispose()
    }
  })

  test("discard all on a section asks first, then discards every file", async () => {
    const { repo, dir } = await createRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 36 })
    try {
      const frame = await waitForUi(setup, (f) => f.includes("new.txt") && f.includes("Untracked"))
      const y = await hover(setup, frame, "Changes")
      const hovered = await waitForUi(setup, (f) => sidebarText(f, y).includes("↺"))
      await clickGlyph(setup, hovered, y, "↺")
      await waitForUi(setup, (f) => f.includes("Discard unstaged changes?") || f.includes("Discard changes in"))
      setup.mockInput.pressKey("y")
      await waitForUi(setup, (f) => f.includes("Discarded changes"))
      expect(readFileSync(join(dir, "b.txt"), "utf8")).toBe("b\n")
      expect(existsSync(join(dir, "new.txt"))).toBe(true)
    } finally {
      await setup.dispose()
    }
  })

  test("stash on the Staged header stashes the staged files", async () => {
    const { repo, dir } = await createRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 36 })
    try {
      const frame = await waitForUi(setup, (f) => f.includes("Staged") && f.includes("a.txt"))
      const y = await hover(setup, frame, "Staged")
      const hovered = await waitForUi(setup, (f) => sidebarText(f, y).includes("⤓"))
      await clickGlyph(setup, hovered, y, "⤓")
      await waitForUi(setup, (f) => f.includes("Stashed 1 file"))
      expect(await loadStashes(dir)).toHaveLength(1)
    } finally {
      await setup.dispose()
    }
  })
})
