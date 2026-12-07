import { testRender } from "@opentui/react/test-utils"
import { afterEach, describe, expect, test } from "bun:test"
import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { App } from "../src/App"
import { execGit } from "../src/git/exec"
import { cleanupTestHarness, createSampleRepo, dismissToast, inSection, toastText, waitForUi } from "./helpers"

afterEach(cleanupTestHarness)

describe("App TUI integration", () => {
  test("automatically refreshes sidebar and diff when files change externally", async () => {
    const repo = await createSampleRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, {
      width: 120,
      height: 32,
    })

    try {
      await waitForUi(setup, (f) => f.includes("alpha.ts") && f.includes("beta.ts"))

      // Move to beta.ts (down past CHANGES section header) and verify initial diff
      setup.mockInput.pressArrow("down")
      await setup.renderOnce()
      setup.mockInput.pressArrow("down")
      await waitForUi(setup, (f) => inSection(f, "working") && f.includes("beta.ts") && f.includes("'new'"))

      // External editor modifies active beta.ts and creates untracked delta.ts
      writeFileSync(join(repo.root, "beta.ts"), "export const beta = 'external-edit'\n")
      writeFileSync(join(repo.root, "delta.ts"), "export const delta = 42\n")

      await waitForUi(
        setup,
        (f) => f.includes("delta.ts") && f.includes("external-edit"),
        4000,
      )
    } finally {
      await setup.dispose()
    }
  })

  test("switches between root repository and submodules via repo switcher (Shift+r)", async () => {
    const subSource = await createSampleRepo()
    const mainRepo = await createSampleRepo()
    await execGit(
      mainRepo.root,
      ["-c", "protocol.file.allow=always", "submodule", "add", subSource.root, "packages/sub-ui"],
      { readonly: false },
    )
    await execGit(mainRepo.root, ["commit", "-m", "add sub-ui"], { readonly: false })
    writeFileSync(
      join(mainRepo.root, "packages/sub-ui", "sub-widget.ts"),
      "export const widget = 'from-submodule'\n",
    )

    const setup = await testRender(<App repo={mainRepo} onExit={() => {}} />, {
      width: 120,
      height: 32,
    })

    try {
      // Root repo shows clickable repo selector in header without mixing sub-widget.ts into root
      const rootFrame = await waitForUi(
        setup,
        (f) => f.includes(" ▾ ") && f.includes("beta.ts"),
      )
      expect(rootFrame).not.toContain("sub-widget.ts")

      // Open Repo Picker with Shift+r ('R'), hover the submodule row and Enter to switch
      setup.mockInput.pressKey("R")
      const pickerFrame = await waitForUi(
        setup,
        (f) =>
          f.includes("Switch repository or submodule (2)") &&
          f.includes("sub  packages/sub-ui"),
      )
      const pickerLines = pickerFrame.split("\n")
      const subY = pickerLines.findIndex((line) => line.includes("sub  packages/sub-ui"))
      const subX = pickerLines[subY]!.indexOf("sub  packages/sub-ui") + 2
      await setup.mockMouse.moveTo(subX, subY)
      await setup.renderOnce()
      setup.mockInput.pressEnter()

      // View switches to submodule packages/sub-ui and renders sub-widget.ts diff
      await waitForUi(setup, (f) => toastText(f).includes("packages/sub-ui") && f.includes("sub-widget.ts"))
      await dismissToast(setup)
      await waitForUi(setup, (f) => !toastText(f) && f.includes("from-submodule"))
    } finally {
      await setup.dispose()
    }
  })
})
