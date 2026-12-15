import { testRender } from "@opentui/react/test-utils"
import { afterEach, expect, test } from "bun:test"
import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { App } from "../src/App"
import { execGit } from "../src/git/exec"
import { cleanupTestHarness, createSampleRepo, inSection, waitForUi } from "./helpers"

afterEach(cleanupTestHarness)

/** True when the diff row showing `text` has the accent bar in its left margin (past the sidebar). */
function marked(frame: string, text: string): boolean {
  const line = frame.split("\n").find((l) => l.includes(text))
  if (!line) return false
  return line.lastIndexOf("▌", line.indexOf(text)) > 24
}

// A diff that fits on screen never scrolls, so the marker is the only sign of which chunk is focused.
test("the focused chunk is marked in the margin while stepping through a short diff", async () => {
  const repo = await createSampleRepo()
  const path = join(repo.root, "gamma.ts")
  const lines = Array.from({ length: 16 }, (_, i) => `const v${i + 1} = ${i + 1}`)
  writeFileSync(path, `${lines.join("\n")}\n`)
  await execGit(repo.root, ["add", "gamma.ts"], { readonly: false })
  await execGit(repo.root, ["commit", "-m", "add gamma"], { readonly: false })
  const updated = [...lines]
  updated[1] = "const v2 = 200"
  updated[13] = "const v14 = 1400"
  writeFileSync(path, `${updated.join("\n")}\n`)

  const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 40 })
  try {
    await waitForUi(setup, (f) => f.includes("gamma.ts"))
    for (let step = 0; step < 8; step++) {
      if (inSection(setup.captureCharFrame(), "working") && setup.captureCharFrame().includes("gamma.ts +2 -2")) break
      setup.mockInput.pressArrow("down")
      await setup.renderOnce()
    }
    await waitForUi(setup, (f) => marked(f, "const v2 = 200"))
    expect(marked(setup.captureCharFrame(), "const v14 = 1400")).toBe(false)

    setup.mockInput.pressKey("]")
    await waitForUi(setup, (f) => marked(f, "const v14 = 1400") && !marked(f, "const v2 = 200"))
  } finally {
    await setup.dispose()
  }
})
