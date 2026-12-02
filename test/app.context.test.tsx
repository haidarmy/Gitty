import { MouseButtons } from "@opentui/core/testing"
import { getRevealLabel } from "../src/components/overlays/ContextMenu"
import { testRender } from "@opentui/react/test-utils"
import { afterEach, describe, expect, test } from "bun:test"
import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { App } from "../src/App"
import { execGit } from "../src/git/exec"
import { cleanupTestHarness, createSampleRepo, inSection, sidebarRow, waitForUi } from "./helpers"

afterEach(cleanupTestHarness)

describe("App TUI integration", () => {
  test("opens dynamic right-click context menu for staged and unstaged files", async () => {
    const repo = await createSampleRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, {
      width: 140,
      height: 32,
    })

    try {
      await waitForUi(setup, (f) => f.includes("alpha.ts") && f.includes("beta.ts"))

      // Right-click staged alpha.ts -> Unstage changes only
      await setup.mockMouse.click(4, sidebarRow(setup.captureCharFrame(), "alpha.ts"), MouseButtons.RIGHT)
      const stagedMenu = await waitForUi(setup, (f) => f.includes("Unstage changes"))
      expect(stagedMenu).toContain("Open in editor")
      expect(stagedMenu).toContain(getRevealLabel())
      expect(stagedMenu).toContain("Copy relative path")
      expect(stagedMenu).not.toContain("Discard Changes")
      setup.mockInput.pressEscape()
      await waitForUi(setup, (f) => !f.includes("Unstage changes"))

      // Right-click unstaged beta.ts -> Stage Changes + Discard Changes...
      await setup.mockMouse.click(4, sidebarRow(setup.captureCharFrame(), "beta.ts"), MouseButtons.RIGHT)
      const unstagedMenu = await waitForUi(
        setup,
        (f) => f.includes("Stage Changes") && f.includes("Discard Changes..."),
      )
      expect(unstagedMenu).toContain("beta.ts")
      expect(unstagedMenu).toContain("▸ Stage Changes")
      expect(unstagedMenu).toContain("Open in editor")
      expect(unstagedMenu).toContain(getRevealLabel())
      expect(unstagedMenu).toContain("Copy relative path")
      // Hovering over the second menu item moves the highlight to Discard Changes...
      await setup.mockMouse.moveTo(8, unstagedMenu.split("\n").findIndex((l) => l.includes("Discard Changes...")))
      const hoveredMenu = await waitForUi(setup, (f) => f.includes("▸ Discard Changes..."))
      expect(hoveredMenu).toContain("▸ Discard Changes...")

      // Trigger discard from menu -> opens DiscardConfirmModal
      setup.mockInput.pressEnter()
      await waitForUi(setup, (f) => f.includes("Discard unstaged changes?"))
      setup.mockInput.pressEscape()
      await waitForUi(setup, (f) => !f.includes("Discard unstaged changes?"))
      await setup.mockMouse.click(4, sidebarRow(setup.captureCharFrame(), "beta.ts"), MouseButtons.RIGHT)
      await waitForUi(setup, (f) => f.includes("Copy relative path"))
      setup.mockInput.pressKey("c")
      await waitForUi(setup, (f) => f.includes("Copied beta.ts"))
    } finally {
      await setup.dispose()
    }
  })

  test("opens per-chunk menu via diff right-click and [m] to stage, unstage, and revert chunks", async () => {
    const repo = await createSampleRepo()
    const multiPath = join(repo.root, "gamma.ts")
    const lines = Array.from({ length: 16 }, (_, i) => `const v${i + 1} = ${i + 1}`)
    writeFileSync(multiPath, `${lines.join("\n")}\n`)
    await execGit(repo.root, ["add", "gamma.ts"], { readonly: false })
    await execGit(repo.root, ["commit", "-m", "add gamma"], { readonly: false })

    const updated = [...lines]
    updated[1] = "const v2 = 200"
    updated[13] = "const v14 = 1400"
    writeFileSync(multiPath, `${updated.join("\n")}\n`)

    const setup = await testRender(<App repo={repo} onExit={() => {}} />, {
      width: 140,
      height: 32,
      kittyKeyboard: true,
    })

    try {
      await waitForUi(setup, (f) => f.includes("gamma.ts"))

      // Select gamma.ts in sidebar (press down until gamma.ts is active in diff header)
      for (let step = 0; step < 8; step++) {
        const frame = setup.captureCharFrame()
        if (inSection(frame, "working") && frame.includes("gamma.ts +2 -2")) break
        setup.mockInput.pressArrow("down")
        await setup.renderOnce()
      }
      await waitForUi(setup, (f) => inSection(f, "working") && f.includes("gamma.ts +2 -2") && f.split("\n")[1]!.includes("↑ ↓"))

      // Right-click inside diff pane on chunk 1 -> Stage Chunk & Revert Chunk...
      await setup.mockMouse.click(70, 5, MouseButtons.RIGHT)
      const chunkMenu = await waitForUi(
        setup,
        (f) => f.includes("Chunk 1/2") && f.includes("Stage Chunk") && f.includes("Revert Chunk..."),
      )
      expect(chunkMenu).toContain("▸ Stage Chunk")
      expect(chunkMenu).toContain("Open in editor")
      expect(chunkMenu).toContain(getRevealLabel())
      // Stage chunk 1 via 's' -> gamma.ts appears in STAGED CHANGES and keeps 1 chunk in CHANGES
      setup.mockInput.pressKey("s")
      await waitForUi(setup, (f) => f.includes("Staged chunk 1 in gamma.ts"))

      // Open chunk menu via 'm' on remaining unstaged chunk and trigger Revert Chunk... -> confirm modal
      await waitForUi(setup, (f) => inSection(f, "working") && f.includes("gamma.ts +1 -1") && !/ - const v2 = 2/.test(f))
      setup.mockInput.pressKey("m")
      await waitForUi(setup, (f) => f.includes("Revert Chunk..."))
      setup.mockInput.pressKey("x")
      await waitForUi(setup, (f) => f.includes("Revert chunk 1?"))
      setup.mockInput.pressKey("y")
      await waitForUi(setup, (f) => f.includes("Reverted chunk 1 in gamma.ts"))

      // Switch to staged gamma.ts and test Unstage chunk
      setup.mockInput.pressKey("h")
      await setup.renderOnce()
      for (let step = 0; step < 8; step++) {
        const frame = setup.captureCharFrame()
        if (inSection(frame, "staged") && frame.includes("gamma.ts +1 -1")) break
        setup.mockInput.pressArrow("up")
        await setup.renderOnce()
      }
      await waitForUi(setup, (f) => inSection(f, "staged") && f.includes("gamma.ts +1 -1") && f.split("\n")[1]!.includes("↑ ↓"))
      setup.mockInput.pressKey("m")
      const stagedChunkMenu = await waitForUi(setup, (f) => f.includes("Unstage chunk"))
      expect(stagedChunkMenu).not.toContain("Revert Chunk")
      setup.mockInput.pressKey("s")
      await waitForUi(setup, (f) => f.includes("Unstaged chunk 1 in gamma.ts"))
      await waitForUi(setup, (f) => inSection(f, "working") && f.includes("gamma.ts +1 -1"))

      // Cmd+z undoes last chunk unstage (re-stages chunk 1), second Cmd+z undoes original chunk stage
      setup.mockInput.pressKey("z", { super: true })
      await waitForUi(setup, (f) => f.includes("Undid unstage of chunk 1 in gamma.ts"))
      await waitForUi(setup, (f) => inSection(f, "staged") && f.includes("gamma.ts +1 -1"))

      setup.mockInput.pressKey("z", { super: true })
      await waitForUi(setup, (f) => f.includes("Undid stage of chunk 1 in gamma.ts"))
      await waitForUi(setup, (f) => inSection(f, "working") && f.includes("gamma.ts +1 -1"))

      setup.mockInput.pressKey("z", { super: true })
      await waitForUi(setup, (f) => f.includes("Nothing to undo"))

      const afterRevert = await Bun.file(multiPath).text()
      expect(afterRevert).toContain("const v2 = 200")
      expect(afterRevert).toContain("const v14 = 14\n")
    } finally {
      await setup.dispose()
    }
  })

  test("closes file context menu and discard confirmation modal when clicking outside", async () => {
    const repo = await createSampleRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, {
      width: 140,
      height: 32,
    })

    try {
      await waitForUi(setup, (f) => f.includes("alpha.ts") && f.includes("beta.ts"))

      // File context menu closes when clicking outside
      await setup.mockMouse.click(4, sidebarRow(setup.captureCharFrame(), "beta.ts"), MouseButtons.RIGHT)
      await waitForUi(setup, (f) => f.includes("Discard Changes..."))
      await setup.mockMouse.click(1, 1, MouseButtons.LEFT)
      await waitForUi(setup, (f) => !f.includes("Discard Changes..."))

      // Open DiscardConfirmModal on beta.ts, verify inside click keeps it open, outside click cancels it
      await setup.mockMouse.click(4, sidebarRow(setup.captureCharFrame(), "beta.ts"), MouseButtons.RIGHT)
      await waitForUi(setup, (f) => f.includes("Discard Changes..."))
      setup.mockInput.pressKey("x")
      const modal = await waitForUi(setup, (f) => f.includes("Discard unstaged changes?"))
      const modalY = modal.split("\n").findIndex((l) => l.includes("Discard unstaged changes?"))
      const modalX = modal.split("\n")[modalY]!.indexOf("Discard unstaged changes?")
      await setup.mockMouse.click(modalX, modalY, MouseButtons.LEFT)
      await setup.renderOnce()
      expect(setup.captureCharFrame()).toContain("Discard unstaged changes?")

      await setup.mockMouse.click(1, 1, MouseButtons.LEFT)
      const afterCancel = await waitForUi(setup, (f) => !f.includes("Discard unstaged changes?"))
      expect(afterCancel).toContain("beta.ts")
    } finally {
      await setup.dispose()
    }
  })
})
