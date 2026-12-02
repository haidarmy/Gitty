import { MouseButtons } from "@opentui/core/testing"
import { testRender } from "@opentui/react/test-utils"
import { afterEach, describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { App } from "../src/App"
import { execGit, resolveRepo } from "../src/git/exec"
import { getTheme } from "../src/theme"
import { cleanupTestHarness, createSampleRepo, footerLine, hasState, hasView, inSection, panelMatches, sidebarRow, sidebarWidth, tempDirs, waitForUi } from "./helpers"

afterEach(cleanupTestHarness)

describe("App TUI integration", () => {
  test("renders source control sections, diff content, and handles keyboard toggles and staging", async () => {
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
          footerLine(frame).includes("gitty-ui") &&
          frame.includes("▾ Staged") &&
          frame.includes("Changes") &&
          frame.includes("Untracked") &&
          frame.includes("alpha = 2"),
      )

      expect(hasState(initialFrame, "main")).toBe(true)
      expect(hasView(initialFrame, "split")).toBe(true)
      expect(panelMatches(setup, "opencode")).toBe(true)
      expect(initialFrame.split("\n")[1]).toContain("↑ ↓")
      expect(initialFrame).toContain("? commands  z stashes  ctrl+g graph  q quit")
      expect(initialFrame).toContain("alpha.ts")

      // Toggle diff view split -> unified with 'v'
      setup.mockInput.pressKey("v")
      await waitForUi(setup, (frame) => hasView(frame, "unified"))

      // Toggle theme dark -> light with 't'
      setup.mockInput.pressKey("t")
      await waitForUi(setup, () => panelMatches(setup, "opencode", "light"))

      // Open command palette with '?' and close with Escape
      setup.mockInput.pressKey("?")
      await waitForUi(setup, (frame) => frame.includes("Commands") && frame.includes("Move selection or scroll down"))
      setup.mockInput.pressEscape()
      await waitForUi(setup, (frame) => !frame.includes("Move selection or scroll down"))

      // Move down past CHANGES header to unstaged beta.ts and verify diff updates
      setup.mockInput.pressKey("j")
      await setup.renderOnce()
      setup.mockInput.pressKey("j")
      const onUnstaged = await waitForUi(
        setup,
        (frame) => frame.includes("beta = 'new'"),
      )
      expect(inSection(onUnstaged, "working")).toBe(true)

      // Move back up to staged alpha.ts and unstage with 's'
      setup.mockInput.pressKey("k")
      await setup.renderOnce()
      setup.mockInput.pressKey("k")
      await waitForUi(setup, (frame) => inSection(frame, "staged") && frame.includes("alpha = 2"))
      setup.mockInput.pressKey("s")
      const afterUnstage = await waitForUi(
        setup,
        (frame) => frame.includes("Unstaged alpha.ts") && !frame.includes("▾ Staged"),
      )
      expect(afterUnstage).toContain("Changes")

      // Quit with 'q'
      setup.mockInput.pressKey("q")
      await setup.renderOnce()
      expect(exited).toBe(true)
    } finally {
      await setup.dispose()
    }
  })

  test("persists selected theme across restarts via GITTY_CONFIG_PATH", async () => {
    const repo = await createSampleRepo()
    const cfgDir = mkdtempSync(join(tmpdir(), "gitty-cfg-"))
    tempDirs.push(cfgDir)
    const cfgPath = join(cfgDir, "nested", "config.json")
    const prevCfg = process.env.GITTY_CONFIG_PATH
    process.env.GITTY_CONFIG_PATH = cfgPath

    try {
      const setup1 = await testRender(<App repo={repo} onExit={() => {}} />, {
        width: 140,
        height: 32,
      })
      try {
        await waitForUi(setup1, () => panelMatches(setup1, "opencode"))
        setup1.mockInput.pressKey("p")
        await waitForUi(setup1, (f) => f.includes("Select theme"))
        setup1.mockInput.pressArrow("down")
        await setup1.renderOnce()
        setup1.mockInput.pressEnter()
        await waitForUi(setup1, (f) => !f.includes("Select theme") && !panelMatches(setup1, "opencode"))
      } finally {
        await setup1.dispose()
      }

      const saved = await Bun.file(cfgPath).json()
      expect(saved.themeName).toBeDefined()
      expect(saved.themeName).not.toBe("opencode")

      const setup2 = await testRender(<App repo={repo} onExit={() => {}} />, {
        width: 140,
        height: 32,
      })
      try {
        const frame2 = await waitForUi(setup2, () => panelMatches(setup2, saved.themeName))
        expect(panelMatches(setup2, saved.themeName)).toBe(true)
      } finally {
        await setup2.dispose()
      }
    } finally {
      if (prevCfg === undefined) {
        delete process.env.GITTY_CONFIG_PATH
      } else {
        process.env.GITTY_CONFIG_PATH = prevCfg
      }
    }
  })

  test("commits staged changes via sidebar commit box", async () => {
    const repo = await createSampleRepo()
    let exited = false
    const setup = await testRender(
      <App repo={repo} onExit={() => { exited = true }} />,
      { width: 120, height: 32 },
    )

    try {
      await waitForUi(
        setup,
        (f) => f.includes("Commit 1 staged") && f.includes("alpha.ts"),
      )

      // Tap commit box with mouse, then click diff area -> blurs commit box so 'q' quits
      await setup.mockMouse.click(8, 3, MouseButtons.LEFT)
      await setup.renderOnce()
      await setup.mockMouse.click(70, 8, MouseButtons.LEFT)
      await setup.renderOnce()
      setup.mockInput.pressKey("q")
      await setup.renderOnce()
      expect(exited).toBe(true)

      // Focus commit box with Shift+c ('C'), type commit message, press Enter to commit
      setup.mockInput.pressKey("C")
      await setup.renderOnce()
      await setup.mockInput.typeText("feat: ship alpha")
      await waitForUi(setup, (f) => f.includes("feat: ship alpha"))

      setup.mockInput.pressEnter()
      await waitForUi(
        setup,
        (f) => f.includes("Committed: feat: ship alpha") && !f.includes("▾ Staged"),
      )

      const logRes = await execGit(repo.root, ["log", "-1", "--pretty=%s"])
      expect(logRes.stdout.trim()).toBe("feat: ship alpha")
    } finally {
      await setup.dispose()
    }
  })

  test("resizes the sidebar by dragging the divider and keeps paths out of the sidebar", async () => {
    const dir = mkdtempSync(join(tmpdir(), "gitty-ui-test-"))
    tempDirs.push(dir)
    await execGit(dir, ["init", "-b", "main"], { readonly: false })
    await execGit(dir, ["config", "user.email", "test@example.com"], { readonly: false })
    await execGit(dir, ["config", "user.name", "Gitty UI Test"], { readonly: false })
    writeFileSync(join(dir, "keep.txt"), "keep\n")
    await execGit(dir, ["add", "."], { readonly: false })
    await execGit(dir, ["commit", "-m", "initial"], { readonly: false })
    mkdirSync(join(dir, "src", "deep"), { recursive: true })
    writeFileSync(join(dir, "src", "deep", "widget.ts"), "export const widget = 1\n")

    const repo = await resolveRepo(dir)
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 32 })

    try {
      const frame = await waitForUi(setup, (f) => inSection(f, "untracked") && f.includes("widget.ts"))
      // Sidebar file rows show the bare name; the diff header keeps the full path
      const header = frame.split("\n")[1] ?? ""
      expect(header).toContain("src/deep/widget.ts")
      expect(header).toContain("widget.ts")

      // Sidebar defaults to list mode and shows bare file names, no directory path
      const fileRow = frame.split("\n")[sidebarRow(frame, "widget.ts")]!.slice(0, 30)
      expect(fileRow).not.toContain("deep")

      // Hovering the divider shows the resize affordance
      const borderX = (f: string) =>
        sidebarWidth(setup) - 1
      const before = borderX(frame)
      expect(frame).not.toContain("⇔")
      // Dragging from inside the sidebar onto the divider must not light up the resize cue
      await setup.mockMouse.pressDown(before - 1, 12, MouseButtons.LEFT)
      await setup.mockMouse.moveTo(before, 12)
      await setup.renderOnce()
      expect(setup.captureCharFrame()).not.toContain("⇔")
      await setup.mockMouse.release(before - 1, 12, MouseButtons.LEFT)
      await setup.mockMouse.moveTo(before, 12)
      await setup.renderOnce()
      expect(setup.captureCharFrame()).toContain("⇔")
      // Dragging the sidebar divider widens the panel
      await setup.mockMouse.drag(before, 6, before + 10, 6, MouseButtons.LEFT)
      await setup.renderOnce()
      const after = borderX(setup.captureCharFrame())
      expect(after).toBeGreaterThan(before)
      expect(setup.captureCharFrame()).toContain("widget.ts")
    } finally {
      await setup.dispose()
    }
  })

  test("renders exact word-level diff background emphasis on changed words in split and unified views", async () => {
    const dir = mkdtempSync(join(tmpdir(), "gitty-worddiff-"))
    tempDirs.push(dir)
    await execGit(dir, ["init", "-b", "main"], { readonly: false })
    await execGit(dir, ["config", "user.email", "test@example.com"], { readonly: false })
    await execGit(dir, ["config", "user.name", "Gitty UI Test"], { readonly: false })
    writeFileSync(join(dir, "Button.tsx"), "export const view = () => <Button>Simpan</Button>\n")
    writeFileSync(join(dir, "notes.txt"), "Label: Simpan\n")
    await execGit(dir, ["add", "."], { readonly: false })
    await execGit(dir, ["commit", "-m", "initial"], { readonly: false })
    writeFileSync(join(dir, "Button.tsx"), "export const view = () => <Button>Save</Button>\n")
    writeFileSync(join(dir, "notes.txt"), "Label: Save\n")

    const theme = getTheme("opencode", "dark")
    const toHex = (rgba: { toInts: () => [number, number, number, number] }) => {
      const [r, g, b] = rgba.toInts()
      return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`
    }
    const findWordBg = (setup: Awaited<ReturnType<typeof testRender>>, word: string) => {
      for (const line of setup.captureSpans().lines) {
        const span = line.spans.find((s) => s.text.includes(word))
        if (span && span.text === word) return toHex(span.bg)
      }
      return undefined
    }

    const repo = await resolveRepo(dir)
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 24 })
    try {
      await waitForUi(setup, (f) => f.includes("Button.tsx") && f.includes("Simpan") && f.includes("Save"))
      const deadline = Date.now() + 3000
      while (Date.now() < deadline) {
        await setup.renderOnce()
        if (findWordBg(setup, "Simpan") === theme.diffRemovedWordBg && findWordBg(setup, "Save") === theme.diffAddedWordBg) {
          break
        }
        await Bun.sleep(15)
      }
      expect(findWordBg(setup, "Simpan")).toBe(theme.diffRemovedWordBg)
      expect(findWordBg(setup, "Save")).toBe(theme.diffAddedWordBg)

      // Unchanged JSX wrapper stays on subtle line background, not word background
      const buttonLine = setup.captureSpans().lines.find((l) => l.spans.some((s) => s.text === "Simpan"))
      const closingSpan = buttonLine?.spans.find((s) => s.text.includes("</"))
      expect(closingSpan ? toHex(closingSpan.bg) : undefined).toBe(theme.diffRemovedBg)

      // Switch to unified view and verify word emphasis remains exact
      setup.mockInput.pressKey("v")
      await waitForUi(setup, (f) => hasView(f, "unified"))
      const unifiedDeadline = Date.now() + 3000
      while (Date.now() < unifiedDeadline) {
        await setup.renderOnce()
        if (findWordBg(setup, "Simpan") === theme.diffRemovedWordBg && findWordBg(setup, "Save") === theme.diffAddedWordBg) {
          break
        }
        await Bun.sleep(15)
      }
      expect(findWordBg(setup, "Simpan")).toBe(theme.diffRemovedWordBg)
      expect(findWordBg(setup, "Save")).toBe(theme.diffAddedWordBg)

      // Switch to plain-text file (notes.txt) and verify word emphasis works without tree-sitter parser
      setup.mockInput.pressKey("j")
      await waitForUi(setup, (f) => f.includes("Label: Save"))
      const txtDeadline = Date.now() + 3000
      while (Date.now() < txtDeadline) {
        await setup.renderOnce()
        if (findWordBg(setup, "Simpan") === theme.diffRemovedWordBg && findWordBg(setup, "Save") === theme.diffAddedWordBg) {
          break
        }
        await Bun.sleep(15)
      }
      expect(findWordBg(setup, "Simpan")).toBe(theme.diffRemovedWordBg)
      expect(findWordBg(setup, "Save")).toBe(theme.diffAddedWordBg)
    } finally {
      await setup.dispose()
    }
  })
})
