import { testRender } from "@opentui/react/test-utils"
import { afterEach, describe, expect, test } from "bun:test"
import { App } from "../src/App"
import { execGit } from "../src/git/exec"
import { cleanupTestHarness, createSampleRepo, waitForUi } from "./helpers"

afterEach(cleanupTestHarness)

/** Rows of the commit box: the accent-bar lines at the top of the sidebar. */
const boxRows = (frame: string) =>
  frame.split("\n").filter((line, index) => index < 20 && line.startsWith("▌") && !line.includes(".ts")).length

describe("commit box", () => {
  test("Shift+Enter adds a line, long text wraps, the box grows, Enter commits both lines", async () => {
    const repo = await createSampleRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 120, height: 40, kittyKeyboard: true })
    try {
      const start = await waitForUi(setup, (f) => f.includes("Commit 1 staged"))
      const initialRows = boxRows(start)

      setup.mockInput.pressKey("C")
      await setup.renderOnce()
      await setup.mockInput.typeText("feat: ship alpha")
      setup.mockInput.pressEnter({ shift: true })
      await setup.renderOnce()
      await setup.mockInput.typeText("a body line that is long enough to wrap past the sidebar width")
      const grown = await waitForUi(setup, (f) => f.includes("feat: ship alpha") && f.includes("sidebar"))
      // Two lines plus at least one wrapped row.
      expect(boxRows(grown)).toBeGreaterThanOrEqual(initialRows + 2)

      setup.mockInput.pressEnter()
      await waitForUi(setup, (f) => f.includes("Committed: feat: ship alpha"))
      const log = await execGit(repo.root, ["log", "-1", "--pretty=%B"])
      expect(log.stdout.trim()).toBe("feat: ship alpha\na body line that is long enough to wrap past the sidebar width")
      const reset = await waitForUi(setup, (f) => f.includes("Commit message"))
      expect(boxRows(reset)).toBe(initialRows)
    } finally {
      await setup.dispose()
    }
  })

  test("fast typing keeps every character", async () => {
    const repo = await createSampleRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 120, height: 40, kittyKeyboard: true })
    try {
      await waitForUi(setup, (f) => f.includes("Commit 1 staged"))
      setup.mockInput.pressKey("C")
      await setup.renderOnce()
      const message = "fix: typing quickly must not drop or repeat characters"
      // Renders land between some keys but not others, so React's copy of the message trails the
      // textarea. Writing that stale copy back used to move the cursor and scramble the text.
      for (let index = 0; index < message.length; index++) {
        setup.mockInput.pressKey(message[index]!)
        if (index % 3 === 0) await setup.renderOnce()
        if (index % 5 === 0) await Bun.sleep(1)
      }
      for (let pass = 0; pass < 5; pass++) await setup.renderOnce()
      setup.mockInput.pressEnter()
      await waitForUi(setup, (f) => f.includes("Committed:"))
      const log = await execGit(repo.root, ["log", "-1", "--pretty=%B"])
      expect(log.stdout.trim()).toBe(message)
    } finally {
      await setup.dispose()
    }
  })
})
