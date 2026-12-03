import { RGBA } from "@opentui/core"
import { MouseButtons } from "@opentui/core/testing"
import { testRender } from "@opentui/react/test-utils"
import { afterEach, describe, expect, test } from "bun:test"
import { App } from "../src/App"
import { getTheme } from "../src/theme"
import { cleanupTestHarness, createSampleRepo, footerLine, hasView, panelMatches, waitForUi } from "./helpers"

afterEach(cleanupTestHarness)

describe("App TUI integration", () => {
  test("command palette searches commands, shows section separators, and runs clicked or submitted command", async () => {
    const repo = await createSampleRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, {
      width: 140,
      height: 32,
    })

    try {
      await waitForUi(setup, (f) => f.includes("? commands") && hasView(f, "split"))

      // Click '? commands' in bottom navbar to open command palette
      const footer = footerLine(setup.captureCharFrame())
      await setup.mockMouse.click(footer.indexOf("? commands") + 2, 31, MouseButtons.LEFT)
      const paletteFrame = await waitForUi(
        setup,
        (f) =>
          f.includes("Commands") &&
          f.includes("Navigation") &&
          f.includes("Source control") &&
          f.includes("Move selection or scroll down"),
      )
      // Overlay scrollbar: solid theme-tinted column, no glyphs, draggable without text selection
      await Bun.sleep(150)
      await setup.renderOnce()
      const scrolled = setup.captureCharFrame()
      expect(scrolled).not.toContain("█")
      const spansFrame = setup.captureSpans()
      const charLines = scrolled.split("\n")
      const contentY = charLines.findIndex((l) => l.includes("Move selection or scroll down"))
      expect(contentY).toBeGreaterThan(0)
      // The bar sits in the last column of the centered 72-column dialog.
      const thumbX = (140 - 72) / 2 + 72 - 1
      const cellBg = (y: number, x: number) => {
        let offset = 0
        for (const span of spansFrame.lines[y]!.spans) {
          if (x >= offset && x < offset + span.width) return span.bg
          offset += span.width
        }
        return undefined
      }
      const thumbBg = RGBA.fromHex(getTheme("opencode", "dark").backgroundActive)
      const thumbY = spansFrame.lines.findIndex((_, y) => cellBg(y, thumbX)?.equals(thumbBg) === true)
      expect(thumbY).toBeGreaterThan(0)
      await setup.mockMouse.drag(thumbX, thumbY, thumbX - 8, thumbY + 11, MouseButtons.LEFT)
      await setup.renderOnce()
      expect(setup.renderer.getSelection()).toBeNull()
      await waitForUi(setup, (f) => f.includes("Quit gitty") && !f.includes("Move selection or scroll down"))
      await setup.mockMouse.drag(thumbX, thumbY + 11, thumbX, thumbY, MouseButtons.LEFT)
      await waitForUi(setup, (f) => f.includes("Move selection or scroll down"))
      const paletteLines = paletteFrame.split("\n")
      const searchIdx = paletteLines.findIndex((line) => line.includes("Search"))
      const navIdx = paletteLines.findIndex((line) => line.includes("Navigation"))
      const sourceIdx = paletteLines.findIndex((line) => line.includes("Source control"))
      expect(navIdx - searchIdx).toBe(2)
      expect(paletteLines[sourceIdx - 1]).not.toContain("────")
      const sectionLine = paletteLines[navIdx]!
      const rowLine = paletteLines.find((line) => line.includes("Move selection or scroll down"))!
      expect(sectionLine.indexOf("Navigation")).toBe(
        rowLine.indexOf("Move selection or scroll down"),
      )
      expect(rowLine.indexOf("Move selection or scroll down")).toBeLessThan(
        rowLine.indexOf("j / Down"),
      )

      // Stationary or horizontally jittering pointer over row 0 must not stick/reset arrow navigation
      const r0y = paletteLines.findIndex((line) => line.includes("Move selection or scroll down"))
      const r0x = paletteLines[r0y]!.indexOf("Move selection or scroll down") + 2
      await setup.mockMouse.moveTo(r0x, r0y)
      await setup.renderOnce()
      for (let step = 0; step < 23; step++) {
         setup.mockInput.pressArrow("down")
       }
      await waitForUi(
        setup,
        (f) => f.includes("Refresh git status and patch") && !f.includes("Move selection or scroll down"),
      )
      await setup.mockMouse.moveTo(r0x + 2, r0y)
      await setup.renderOnce()
      const afterJitter = setup.captureCharFrame()
      expect(afterJitter).toContain("Refresh git status and patch")
      expect(afterJitter).not.toContain("Move selection or scroll down")
      for (let step = 0; step < 23; step++) {
         setup.mockInput.pressArrow("up")
       }
      await waitForUi(
        setup,
        (f) => f.includes("Navigation") && f.includes("Move selection or scroll down"),
      )
      // Appearance and layout options live in the settings menu, which looks like the palette.
      await setup.mockInput.typeText("settings")
      const filteredFrame = await waitForUi(
        setup,
        (f) => f.includes("Open settings") && !f.includes("Move selection or scroll down"),
      )
      expect(filteredFrame).not.toContain("Toggle split / unified diff view")
      const lines = filteredFrame.split("\n")
      const cmdY = lines.findIndex((line) => line.includes("Open settings"))
      const cmdX = lines[cmdY]!.indexOf("Open settings")
      await setup.mockMouse.click(cmdX + 2, cmdY, MouseButtons.LEFT)
      const menu = await waitForUi(setup, (f) => f.includes("Settings") && f.includes("Diff view (split / unified)"))
      expect(menu).toContain("Appearance")
      expect(menu).toContain("split")

      await setup.mockInput.typeText("diff view")
      const found = await waitForUi(setup, (f) => f.includes("Diff view (split / unified)") && !f.includes("Theme mode"))
      const rows = found.split("\n")
      const rowY = rows.findIndex((line) => line.includes("Diff view (split / unified)"))
      await setup.mockMouse.click(rows[rowY]!.indexOf("Diff view") + 2, rowY, MouseButtons.LEFT)
      // The menu stays open and shows the new value.
      const changed = await waitForUi(
        setup,
        (f) => f.includes("Settings") && (f.split("\n").find((line) => line.includes("Diff view (split")) ?? "").includes("unified"),
      )
      expect(changed.split("\n").find((line) => line.includes("Diff view (split"))).toContain("unified")

      // Esc goes back to the palette, a second Esc closes it
      setup.mockInput.pressEscape()
      await waitForUi(setup, (f) => f.includes("Commands"))
      setup.mockInput.pressEscape()
      await waitForUi(setup, (f) => !f.includes("Commands"))

      setup.mockInput.pressKey("?")
      await waitForUi(setup, (f) => f.includes("Commands") && f.includes("Navigation"))
      await setup.mockInput.typeText("quit")
      await waitForUi(setup, (f) => f.includes("Quit gitty") && !f.includes("Move selection"))
      setup.mockInput.pressEnter()
    } finally {
      await setup.dispose()
    }
  })

  test("e key and command palette open active file in $EDITOR and refresh edits", async () => {
    const repo = await createSampleRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, {
      width: 140,
      height: 32,
    })
    const script = `${repo.root}/.git/fake-editor.js`
    await Bun.write(
      script,
      `import { appendFileSync } from "node:fs"; appendFileSync(process.argv[2], "\\n// edited-by-test\\n");`,
    )
    const previousVisual = process.env.VISUAL
    process.env.VISUAL = `${process.execPath} ${script}`

    try {
      await waitForUi(setup, (f) => f.includes("alpha.ts") && f.includes("beta.ts"))

      setup.mockInput.pressKey("?")
      await waitForUi(setup, (f) => f.includes("Commands"))
      await setup.mockInput.typeText("$EDITOR")
      await waitForUi(setup, (f) => f.includes("Open active file in $EDITOR"))
      setup.mockInput.pressEscape()
      await waitForUi(setup, (f) => !f.includes("Open active file in $EDITOR"))

      // Move from alpha.ts -> CHANGES header -> beta.ts (unstaged) so edits show in active diff
      setup.mockInput.pressKey("j")
      await setup.renderOnce()
      setup.mockInput.pressKey("j")
      await waitForUi(setup, (f) => f.includes("export const beta = 'new'"))

      setup.mockInput.pressKey("e")
      await waitForUi(setup, (f) => f.includes("// edited-by-test"))
    } finally {
      if (previousVisual === undefined) delete process.env.VISUAL
      else process.env.VISUAL = previousVisual
      await setup.dispose()
    }
  })

  test("closes command palette, ref picker, repo picker, and reverts theme picker when clicking outside", async () => {
    const repo = await createSampleRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, {
      width: 140,
      height: 32,
    })

    try {
      await waitForUi(setup, () => panelMatches(setup, "opencode"))

      // Command palette stays open when clicking title, closes on outside click
      setup.mockInput.pressKey("?")
      const palette = await waitForUi(setup, (f) => f.includes("Commands") && f.includes("Navigation"))
      const titleY = palette.split("\n").findIndex((l) => l.includes("Commands"))
      const titleX = palette.split("\n")[titleY]!.indexOf("Commands")
      await setup.mockMouse.click(titleX, titleY, MouseButtons.LEFT)
      await setup.renderOnce()
      expect(setup.captureCharFrame()).toContain("Commands")
      await setup.mockMouse.click(1, 1, MouseButtons.LEFT)
      await waitForUi(setup, (f) => !f.includes("Move selection or scroll down"))

      // Ref picker closes on outside click
      setup.mockInput.pressKey("c")
      await waitForUi(setup, (f) => f.includes("Compare branch or commit"))
      await setup.mockMouse.click(1, 1, MouseButtons.LEFT)
      await waitForUi(setup, (f) => !f.includes("Compare branch or commit"))

      // Repo picker closes on outside click
      setup.mockInput.pressKey("R")
      await waitForUi(setup, (f) => f.includes("Switch repository or submodule"))
      await setup.mockMouse.click(1, 1, MouseButtons.LEFT)
      await waitForUi(setup, (f) => !f.includes("Switch repository or submodule"))

      // Theme picker closes AND reverts live-previewed theme on outside click
      setup.mockInput.pressKey("p")
      await waitForUi(setup, (f) => f.includes("Select theme"))
      await setup.mockInput.typeText("dracula")
      await waitForUi(setup, (f) => f.includes("dracula"))
      await setup.mockMouse.click(1, 1, MouseButtons.LEFT)
      const reverted = await waitForUi(
        setup,
        (f) => !f.includes("Select theme") && panelMatches(setup, "opencode"),
      )
      expect(panelMatches(setup, "opencode")).toBe(true)
      expect(reverted).not.toContain("dracula")
    } finally {
      await setup.dispose()
    }
  })
})
