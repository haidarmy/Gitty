import { MouseButtons } from "@opentui/core/testing"
import { testRender } from "@opentui/react/test-utils"
import { afterEach, expect, test } from "bun:test"
import { existsSync } from "node:fs"
import { join } from "node:path"
import { App } from "../src/App"
import { cleanupTestHarness, createSampleRepo, sidebarRow, waitForUi } from "./helpers"

afterEach(cleanupTestHarness)

test("arrows move the highlighted dialog button and Enter presses it", async () => {
  const repo = await createSampleRepo()
  const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 100, height: 28 })
  try {
    const frame = await waitForUi(setup, (f) => f.includes("gamma.ts"))
    await setup.mockMouse.click(5, sidebarRow(frame, "gamma.ts"), MouseButtons.LEFT)
    await setup.renderOnce()
    setup.mockInput.pressKey("x")
    await waitForUi(setup, (f) => f.includes("Delete untracked file?") && f.includes("Cancel") && f.includes("Confirm"))

    setup.mockInput.pressArrow("left")
    await setup.renderOnce()
    setup.mockInput.pressEnter()
    await waitForUi(setup, (f) => !f.includes("Delete untracked file?"))
    expect(existsSync(join(repo.root, "gamma.ts"))).toBe(true)

    setup.mockInput.pressKey("x")
    await waitForUi(setup, (f) => f.includes("Delete untracked file?"))
    setup.mockInput.pressArrow("left")
    await setup.renderOnce()
    setup.mockInput.pressArrow("right")
    await setup.renderOnce()
    setup.mockInput.pressEnter()
    await waitForUi(setup, (f) => !f.includes("Delete untracked file?"))
    await waitForUi(setup, () => !existsSync(join(repo.root, "gamma.ts")))
  } finally {
    await setup.dispose()
  }
})
