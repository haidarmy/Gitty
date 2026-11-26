import { destroyTreeSitterClient } from "@opentui/core"
import { testRender } from "@opentui/react/test-utils"
import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { App } from "../src/App"
import { execGit, resolveRepo } from "../src/git"

const tempDirs: string[] = []

async function createSampleRepo() {
  const dir = mkdtempSync(join(tmpdir(), "gitty-ui-test-"))
  tempDirs.push(dir)
  await execGit(dir, ["init", "-b", "main"], { readonly: false })
  await execGit(dir, ["config", "user.email", "test@example.com"], { readonly: false })
  await execGit(dir, ["config", "user.name", "Gitty UI Test"], { readonly: false })

  writeFileSync(join(dir, "alpha.ts"), "export const alpha = 1\n")
  writeFileSync(join(dir, "beta.ts"), "export const beta = 'old'\n")
  await execGit(dir, ["add", "."], { readonly: false })
  await execGit(dir, ["commit", "-m", "initial"], { readonly: false })

  // Staged modification
  writeFileSync(join(dir, "alpha.ts"), "export const alpha = 2\n")
  await execGit(dir, ["add", "alpha.ts"], { readonly: false })

  // Unstaged modification
  writeFileSync(join(dir, "beta.ts"), "export const beta = 'new'\n")

  // Untracked file
  writeFileSync(join(dir, "gamma.ts"), "export const gamma = true\n")

  return resolveRepo(dir)
}

async function waitForUi(
  setup: Awaited<ReturnType<typeof testRender>>,
  predicate: (frame: string) => boolean,
  timeoutMs = 3000,
): Promise<string> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    await setup.renderOnce()
    const frame = setup.captureCharFrame()
    if (predicate(frame)) return frame
    await Bun.sleep(15)
  }
  await setup.renderOnce()
  const lastFrame = setup.captureCharFrame()
  throw new Error(`Timed out waiting for UI condition.\nLast frame:\n${lastFrame}`)
}

afterEach(async () => {
  await destroyTreeSitterClient()
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    rmSync(dir, { recursive: true, force: true })
  }
})

describe("App TUI integration", () => {
  test("renders VSCode sections, diff content, and handles keyboard toggles and staging", async () => {
    const repo = await createSampleRepo()
    let exited = false
    const setup = await testRender(
      <App repo={repo} onExit={() => { exited = true }} />,
      { width: 140, height: 32 },
    )

    try {
      const initialFrame = await waitForUi(
        setup,
        (frame) =>
          frame.includes("Gitty") &&
          frame.includes("STAGED CHANGES") &&
          frame.includes("CHANGES") &&
          frame.includes("UNTRACKED") &&
          frame.includes("alpha = 2"),
      )

      expect(initialFrame).toContain("⎇ main")
      expect(initialFrame).toContain("[split]")
      expect(initialFrame).toContain("[dark]")
      expect(initialFrame).toContain("alpha.ts")

      // Toggle diff view split -> unified with 'v'
      setup.mockInput.pressKey("v")
      await waitForUi(setup, (frame) => frame.includes("[unified]"))

      // Toggle theme dark -> light with 't'
      setup.mockInput.pressKey("t")
      await waitForUi(setup, (frame) => frame.includes("[light]"))

      // Open help modal with '?' and close with Escape
      setup.mockInput.pressKey("?")
      await waitForUi(setup, (frame) => frame.includes("Gitty Keyboard Shortcuts"))
      setup.mockInput.pressEscape()
      await waitForUi(setup, (frame) => !frame.includes("Gitty Keyboard Shortcuts"))

      // Press 's' on selected staged file (alpha.ts) to unstage it
      setup.mockInput.pressKey("s")
      const afterUnstage = await waitForUi(
        setup,
        (frame) => frame.includes("Unstaged alpha.ts") && !frame.includes("STAGED CHANGES"),
      )
      expect(afterUnstage).toContain("CHANGES")

      // Quit with 'q'
      setup.mockInput.pressKey("q")
      await setup.renderOnce()
      expect(exited).toBe(true)
    } finally {
      await setup.dispose()
    }
  })
})
