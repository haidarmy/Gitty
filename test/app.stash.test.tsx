import { MouseButtons } from "@opentui/core/testing"
import { testRender } from "@opentui/react/test-utils"
import { afterEach, describe, expect, test } from "bun:test"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { App } from "../src/App"
import { execGit, resolveRepo } from "../src/git/exec"
import { loadStashes } from "../src/git/stash"
import { cleanupTestHarness, tempDirs, waitForUi } from "./helpers"

afterEach(cleanupTestHarness)

async function createStashRepo() {
  const dir = mkdtempSync(join(tmpdir(), "gitty-ui-stash-"))
  tempDirs.push(dir)
  await execGit(dir, ["init", "-b", "main"], { readonly: false })
  await execGit(dir, ["config", "user.email", "test@example.com"], { readonly: false })
  await execGit(dir, ["config", "user.name", "Gitty UI Stash Test"], { readonly: false })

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

async function createNestedStashRepo() {
  const dir = mkdtempSync(join(tmpdir(), "gitty-ui-stash-nested-"))
  tempDirs.push(dir)
  await execGit(dir, ["init", "-b", "main"], { readonly: false })
  await execGit(dir, ["config", "user.email", "test@example.com"], { readonly: false })
  await execGit(dir, ["config", "user.name", "Gitty UI Nested Stash Test"], { readonly: false })

  mkdirSync(join(dir, "src", "nested"), { recursive: true })
  writeFileSync(join(dir, "src", "nested", "deep.ts"), "export const deep = 'before'\n")
  await execGit(dir, ["add", "."], { readonly: false })
  await execGit(dir, ["commit", "-m", "initial"], { readonly: false })

  writeFileSync(join(dir, "src", "nested", "deep.ts"), "export const deep = 'after'\n")
  mkdirSync(join(dir, "src", "assets"), { recursive: true })
  writeFileSync(join(dir, "src", "assets", "icon.txt"), "svg-placeholder\n")
  await execGit(dir, ["stash", "push", "-u", "-m", "nested-wip"], { readonly: false })

  writeFileSync(join(dir, "root.txt"), "top\n")
  await execGit(dir, ["stash", "push", "-u", "-m", "top-wip"], { readonly: false })

  return resolveRepo(dir)
}

describe("App stash workflow", () => {
  test("opens stash list via z, filters, and opens stash changes with tracked + untracked files", async () => {
    const repo = await createStashRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, {
      width: 140,
      height: 32,
    })

    try {
      await waitForUi(setup, (f) => f.includes("[?] command  [z] stashes  [q] quit"))

      // Open via 'z'
      setup.mockInput.pressKey("z")
      const listFrame = await waitForUi(
        setup,
        (f) => f.includes("Stashes") && f.includes("hotfix-wip") && f.includes("feature-wip"),
      )
      expect(listFrame).toContain("stash@{0}")
      expect(listFrame).toContain("stash@{1}")

      // Filter narrows stashes to feature-wip
      await setup.mockInput.typeText("feature")
      const filtered = await waitForUi(
        setup,
        (f) => f.includes("feature-wip") && !f.includes("hotfix-wip"),
      )
      expect(filtered).toContain("stash@{1}")

      // Enter -> action modal -> Enter ("Open all changes")
      setup.mockInput.pressEnter()
      const actionFrame = await waitForUi(
        setup,
        (f) =>
          f.includes("Stash: stash@{1}") &&
          f.includes("Open all changes") &&
          f.includes("Apply stash") &&
          f.includes("Pop stash") &&
          f.includes("Rename stash...") &&
          f.includes("Drop stash..."),
      )
      expect(actionFrame).toContain("Inspect stash diff")

      setup.mockInput.pressEnter()
      const stashDiffFrame = await waitForUi(
        setup,
        (f) =>
          f.includes("[STASH]") &&
          f.includes("CHANGED FILES") &&
          f.includes("alpha.ts") &&
          f.includes("extra.ts") &&
          f.includes("alpha = 42"),
      )
      expect(stashDiffFrame).toContain("[stash@{1}:")

      // Footer click on [z] stashes opens Stashes modal when in stash view
      await setup.mockInput.typeText("") // noop flush
      setup.mockInput.pressKey("z")
      await waitForUi(setup, (f) => f.includes("Stashes"))
      setup.mockInput.pressEscape()
      await waitForUi(setup, (f) => !f.includes("[←/→] Tree"))

      // Command Palette also exposes "Open stashes list"
      setup.mockInput.pressKey("?")
      await waitForUi(setup, (f) => f.includes("Commands"))
      await setup.mockInput.typeText("stashes")
      await waitForUi(setup, (f) => f.includes("Open stashes list"))
      setup.mockInput.pressEnter()
      await waitForUi(setup, (f) => f.includes("Stashes") && f.includes("hotfix-wip"))
    } finally {
      await setup.dispose()
    }
  })

  test("opens stash-only sidebar context menu and applies one file", async () => {
    const repo = await createStashRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, {
      width: 140,
      height: 32,
    })

    try {
      await waitForUi(setup, (f) => f.includes("[z] stashes"))
      setup.mockInput.pressKey("z")
      await waitForUi(setup, (f) => f.includes("feature-wip") && f.includes("hotfix-wip"))
      await setup.mockInput.typeText("feature")
      await waitForUi(setup, (f) => f.includes("feature-wip") && !f.includes("hotfix-wip"))
      setup.mockInput.pressEnter()
      await waitForUi(setup, (f) => f.includes("Stash: stash@{1}") && f.includes("Open all changes"))
      setup.mockInput.pressEnter()
      await waitForUi(setup, (f) => f.includes("[STASH]") && f.includes("alpha = 42") && f.includes("extra.ts"))

      const frame = setup.captureCharFrame()
      const alphaRow = frame.split("\n").findIndex((line) => {
        const alphaColumn = line.indexOf("alpha.ts")
        return alphaColumn >= 0 && alphaColumn < 30
      })
      expect(alphaRow).toBeGreaterThanOrEqual(0)
      await setup.mockMouse.click(4, alphaRow, MouseButtons.RIGHT)
      const menu = await waitForUi(setup, (f) => f.includes("Apply File Changes"))
      expect(menu).toContain("Copy Relative Path")
      expect(menu).not.toContain("Open in Editor")
      expect(menu).not.toContain("Reveal in")
      setup.mockInput.pressKey("c")
      await waitForUi(setup, (f) => f.includes("Copied alpha.ts"))
      await setup.mockMouse.click(4, alphaRow, MouseButtons.RIGHT)
      await waitForUi(setup, (f) => f.includes("Apply File Changes"))
      setup.mockInput.pressEnter()

      const working = await waitForUi(
        setup,
        (f) => f.includes("[working]") && f.includes("alpha = 42") && f.includes("Applied alpha.ts from stash@{1}"),
      )
      expect(working).not.toContain("Apply File Changes")
      expect(readFileSync(join(repo.root, "alpha.ts"), "utf8")).toBe("export const alpha = 42\n")
      expect(existsSync(join(repo.root, "extra.ts"))).toBe(false)
      expect(await loadStashes(repo.root)).toHaveLength(2)
    } finally {
      await setup.dispose()
    }
  })

  test("renames active stash, updates TopBar, and drops active stash back to Working Tree", async () => {
    const repo = await createStashRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, {
      width: 140,
      height: 32,
    })

    try {
      await waitForUi(setup, (f) => f.includes("[z] stashes"))

      // Open stash@{0} (hotfix-wip)
      setup.mockInput.pressKey("z")
      await waitForUi(setup, (f) => f.includes("hotfix-wip"))
      setup.mockInput.pressEnter()
      await waitForUi(setup, (f) => f.includes("Stash: stash@{0}"))
      setup.mockInput.pressEnter()
      await waitForUi(setup, (f) => f.includes("[STASH]") && f.includes("alpha = 99"))

      // Re-open z -> Enter -> select Rename stash... (index 3)
      setup.mockInput.pressKey("z")
      await waitForUi(setup, (f) => f.includes("hotfix-wip"))
      setup.mockInput.pressEnter()
      await waitForUi(setup, (f) => f.includes("Rename stash..."))
      setup.mockInput.pressArrow("down")
      setup.mockInput.pressArrow("down")
      setup.mockInput.pressArrow("down")
      await setup.renderOnce()
      setup.mockInput.pressEnter()

      await waitForUi(setup, (f) => f.includes("Rename stash@{0}"))
      await setup.mockInput.typeText("-v2")
      await setup.renderOnce()
      setup.mockInput.pressEnter()

      // List updates and active TopBar label updates
      const renamedFrame = await waitForUi(
        setup,
        (f) => f.includes("Stashes") && f.includes("hotfix-wip-v2"),
      )
      expect(renamedFrame).toContain("hotfix-wip-v2")
      expect(renamedFrame).toContain("[stash@{0}: On main: hotfix-wip-v2]")

      // Enter -> select Drop stash... (index 4) -> confirm with y
      setup.mockInput.pressEnter()
      await waitForUi(setup, (f) => f.includes("Drop stash..."))
      setup.mockInput.pressArrow("down")
      setup.mockInput.pressArrow("down")
      setup.mockInput.pressArrow("down")
      setup.mockInput.pressArrow("down")
      await setup.renderOnce()
      setup.mockInput.pressEnter()

      await waitForUi(setup, (f) => f.includes("Drop stash@{0}?"))
      setup.mockInput.pressKey("y")

      await waitForUi(setup, (f) => f.includes("Stashes") && f.includes("Dropped stash@{0}"))
      setup.mockInput.pressEscape()
      const backToWorking = await waitForUi(setup, (f) => f.includes("[working]"))
      expect(backToWorking).not.toContain("[STASH]")
      expect(await loadStashes(repo.root)).toHaveLength(1)
    } finally {
      await setup.dispose()
    }
  })

  test("applies and pops stash back to Working Tree and clicks footer [z] stashes", async () => {
    const repo = await createStashRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, {
      width: 140,
      height: 32,
    })

    try {
      const initial = await waitForUi(setup, (f) => f.includes("[z] stashes"))
      const footerLines = initial.split("\n")
      const footerY = footerLines.findIndex((l) => l.includes("[z] stashes"))
      const stashX = footerLines[footerY]!.indexOf("[z] stashes") + 1

      // Click [z] stashes in footer
      await setup.mockMouse.click(stashX, footerY, MouseButtons.LEFT)
      await waitForUi(setup, (f) => f.includes("Stashes") && f.includes("feature-wip"))

      // Select stash@{1} (feature-wip) -> Pop stash (index 2)
      setup.mockInput.pressArrow("down")
      await setup.renderOnce()
      setup.mockInput.pressEnter()
      await waitForUi(setup, (f) => f.includes("Stash: stash@{1}"))
      setup.mockInput.pressArrow("down")
      setup.mockInput.pressArrow("down")
      await setup.renderOnce()
      setup.mockInput.pressEnter()

      const popped = await waitForUi(
        setup,
        (f) => f.includes("Popped stash@{1}") && f.includes("alpha.ts") && f.includes("extra.ts"),
      )
      expect(popped).toContain("[working]")
      expect(readFileSync(join(repo.root, "extra.ts"), "utf8")).toContain("stashed")
      expect(await loadStashes(repo.root)).toHaveLength(1)

      // Reset working tree, then test Apply stash on remaining stash@{0} (keeps stash)
      await execGit(repo.root, ["reset", "--hard", "HEAD"], { readonly: false })
      await execGit(repo.root, ["clean", "-fd"], { readonly: false })
      setup.mockInput.pressKey("z")
      await waitForUi(setup, (f) => f.includes("Stashes") && f.includes("hotfix-wip"))
      setup.mockInput.pressEnter()
      await waitForUi(setup, (f) => f.includes("Stash: stash@{0}"))
      setup.mockInput.pressArrow("down")
      await setup.renderOnce()
      setup.mockInput.pressEnter()

      const applied = await waitForUi(
        setup,
        (f) => f.includes("Applied stash@{0}") && f.includes("alpha = 99"),
      )
      expect(applied).toContain("[working]")
      expect(await loadStashes(repo.root)).toHaveLength(1)
    } finally {
      await setup.dispose()
    }
  })

  test("expands stash into nested directory tree and opens nested file directly", async () => {
    const repo = await createNestedStashRepo()
    let exitCount = 0
    const setup = await testRender(<App repo={repo} onExit={() => { exitCount++ }} />, {
      width: 140,
      height: 32,
    })

    try {
      await waitForUi(setup, (f) => f.includes("[z] stashes"))

      // Collapsed on open: nested paths hidden until expanded
      setup.mockInput.pressKey("z")
      const initialModal = await waitForUi(
        setup,
        (f) => f.includes("top-wip") && f.includes("nested-wip"),
      )
      expect(initialModal).toContain("▸ [stash@{0}]")
      expect(initialModal).toContain("▸ [stash@{1}]")
      expect(initialModal).not.toContain("deep.ts")

      // Move to stash@{1} and press Right to lazy-load + expand nested tree
      setup.mockInput.pressArrow("down")
      await setup.renderOnce()
      setup.mockInput.pressArrow("right")
      const expandedFrame = await waitForUi(
        setup,
        (f) => f.includes("deep.ts") && f.includes("icon.txt"),
      )
      expect(expandedFrame).toContain("▾ [stash@{1}]")
      expect(expandedFrame).toContain("assets")
      expect(expandedFrame).toContain("nested")
      expect(expandedFrame).toContain("deep.ts")
      expect(expandedFrame).toContain("icon.txt")

      // Press Left to collapse stash@{1}, then click chevron to re-expand
      setup.mockInput.pressArrow("left")
      const collapsedFrame = await waitForUi(setup, (f) => !f.includes("deep.ts"))
      expect(collapsedFrame).toContain("▸ [stash@{1}]")

      const lines = collapsedFrame.split("\n")
      const stashRowY = lines.findIndex((l) => l.includes("▸ [stash@{1}]"))
      const chevronX = lines[stashRowY]!.indexOf("▸ [stash@{1}]")
      await setup.mockMouse.click(chevronX, stashRowY, MouseButtons.LEFT)
      await waitForUi(setup, (f) => f.includes("deep.ts") && f.includes("icon.txt"))

      // Clicking a file in the tree previews it in [STASH] mode WITHOUT closing the stash picker
      const expandedClickLines = setup.captureCharFrame().split("\n")
      const iconRowY = expandedClickLines.findIndex((l) => l.includes("icon.txt"))
      const iconRowX = expandedClickLines[iconRowY]!.indexOf("icon.txt")
      await setup.mockMouse.click(iconRowX, iconRowY, MouseButtons.LEFT)
      const clickedFileFrame = await waitForUi(
        setup,
        (f) => f.includes("[STASH]") && f.includes("svg-placeholder"),
      )
      expect(clickedFileFrame).toContain("Stashes")
      expect(clickedFileFrame).toContain("deep.ts")

      // Navigate into nested file deep.ts from the still-open picker and press Enter to open + close modal
      // Row indices from icon.txt: Down(nested) -> Down(deep.ts)
      setup.mockInput.pressArrow("down")
      await setup.renderOnce()
      setup.mockInput.pressArrow("down")
      await setup.renderOnce()
      setup.mockInput.pressArrow("left") // jumps from deep.ts -> nested
      await setup.renderOnce()
      setup.mockInput.pressArrow("down") // back to deep.ts
      await setup.renderOnce()
      setup.mockInput.pressEnter()

      const openedFrame = await waitForUi(
        setup,
        (f) =>
          f.includes("[STASH]") &&
          f.includes("deep = 'after'") &&
          !f.includes("[←/→] Tree"),
      )
      expect(openedFrame).toContain("[stash@{1}:")
      expect(openedFrame).toContain("deep.ts")

      // Press q in stash mode returns to Working Tree instead of exiting Gitty
      setup.mockInput.pressKey("q")
      const exitedStashFrame = await waitForUi(
        setup,
        (f) => f.includes("[working]") && !f.includes("[STASH]"),
      )
      expect(exitedStashFrame).toContain("Returned to Working Tree")
      expect(exitCount).toBe(0)

      // Pressing q again in Working Tree exits Gitty
      setup.mockInput.pressKey("q")
      await setup.renderOnce()
      expect(exitCount).toBe(1)
    } finally {
      await setup.dispose()
    }
  })

  test("closes stash picker, action, rename, and drop confirmation modals when clicking outside", async () => {
    const repo = await createStashRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, {
      width: 140,
      height: 32,
    })

    try {
      await waitForUi(setup, (f) => f.includes("[z] stashes"))

      // Stash picker closes on outside click
      setup.mockInput.pressKey("z")
      await waitForUi(setup, (f) => f.includes("Stashes") && f.includes("hotfix-wip"))
      await setup.mockMouse.click(1, 1, MouseButtons.LEFT)
      await waitForUi(setup, (f) => !f.includes("[←/→] Tree"))

      // Stash rename modal keeps open on inside click, cancels back to action modal on outside click
      setup.mockInput.pressKey("z")
      await waitForUi(setup, (f) => f.includes("hotfix-wip"))
      setup.mockInput.pressEnter()
      await waitForUi(setup, (f) => f.includes("Rename stash..."))
      for (let i = 0; i < 3; i++) setup.mockInput.pressArrow("down")
      await setup.renderOnce()
      setup.mockInput.pressEnter()
      const renameFrame = await waitForUi(setup, (f) => f.includes("Rename stash@{0}"))
      const renameY = renameFrame.split("\n").findIndex((l) => l.includes("Rename stash@{0}"))
      const renameX = renameFrame.split("\n")[renameY]!.indexOf("Rename stash@{0}")
      await setup.mockMouse.click(renameX, renameY, MouseButtons.LEFT)
      await setup.renderOnce()
      expect(setup.captureCharFrame()).toContain("Rename stash@{0}")
      await setup.mockMouse.click(1, 1, MouseButtons.LEFT)
      await waitForUi(setup, (f) => f.includes("Stash: stash@{0}") && !f.includes("Rename stash@{0}"))

      // Stash drop confirm modal keeps open on inside click, cancels back to action modal on outside click
      setup.mockInput.pressArrow("down")
      await setup.renderOnce()
      setup.mockInput.pressEnter()
      const dropFrame = await waitForUi(setup, (f) => f.includes("Drop stash@{0}?"))
      const dropY = dropFrame.split("\n").findIndex((l) => l.includes("Drop stash@{0}?"))
      const dropX = dropFrame.split("\n")[dropY]!.indexOf("Drop stash@{0}?")
      await setup.mockMouse.click(dropX, dropY, MouseButtons.LEFT)
      await setup.renderOnce()
      expect(setup.captureCharFrame()).toContain("Drop stash@{0}?")
      await setup.mockMouse.click(1, 1, MouseButtons.LEFT)
      await waitForUi(setup, (f) => f.includes("Stash: stash@{0}") && !f.includes("Drop stash@{0}?"))

      // Stash action modal returns to stash picker on outside click, then outside click closes stash picker
      await setup.mockMouse.click(1, 1, MouseButtons.LEFT)
      await waitForUi(setup, (f) => f.includes("Stashes") && !f.includes("Stash: stash@{0}"))
      await setup.mockMouse.click(1, 1, MouseButtons.LEFT)
      await waitForUi(setup, (f) => !f.includes("[←/→] Tree"))
      expect(await loadStashes(repo.root)).toHaveLength(2)
    } finally {
      await setup.dispose()
    }
  })
})
