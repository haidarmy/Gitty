import { destroyTreeSitterClient } from "@opentui/core"
import { MouseButtons } from "@opentui/core/testing"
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
          frame.includes("Gitty") &&
          frame.includes("STAGED CHANGES") &&
          frame.includes("CHANGES") &&
          frame.includes("UNTRACKED") &&
          frame.includes("alpha = 2"),
      )

      expect(initialFrame).toContain("⎇ main")
      expect(initialFrame).toContain("[split]")
      expect(initialFrame).toContain("[dark]")
      expect(initialFrame).toContain("[↑] 1/1 [↓]")
      expect(initialFrame).toContain("[?] command  [z] zen  [q] quit")
      expect(initialFrame).not.toContain("[?] help")
      expect(initialFrame).toContain("alpha.ts")

      // Toggle diff view split -> unified with 'v'
      setup.mockInput.pressKey("v")
      await waitForUi(setup, (frame) => frame.includes("[unified]"))

      // Toggle theme dark -> light with 't'
      setup.mockInput.pressKey("t")
      await waitForUi(setup, (frame) => frame.includes("[light]"))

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
      expect(onUnstaged).toContain("[WORKING]")

      // Move back up to staged alpha.ts and unstage with 's'
      setup.mockInput.pressKey("k")
      await setup.renderOnce()
      setup.mockInput.pressKey("k")
      await waitForUi(setup, (frame) => frame.includes("[STAGED]") && frame.includes("alpha = 2"))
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
        await waitForUi(setup1, (f) => f.includes("[opencode]"))
        setup1.mockInput.pressKey("p")
        await waitForUi(setup1, (f) => f.includes("Select Theme"))
        setup1.mockInput.pressArrow("down")
        await setup1.renderOnce()
        setup1.mockInput.pressEnter()
        await waitForUi(setup1, (f) => !f.includes("Select Theme") && !f.includes("[opencode]"))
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
        const frame2 = await waitForUi(setup2, (f) => f.includes(`[${saved.themeName}]`))
        expect(frame2).toContain(`[${saved.themeName}]`)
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

  test("opens dynamic right-click context menu for staged and unstaged files", async () => {
    const repo = await createSampleRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, {
      width: 140,
      height: 32,
    })

    try {
      await waitForUi(setup, (f) => f.includes("alpha.ts") && f.includes("beta.ts"))

      // Right-click staged alpha.ts at row 10 (below framed commit box + button + separator) -> Unstage Changes only
      await setup.mockMouse.click(4, 10, MouseButtons.RIGHT)
      const stagedMenu = await waitForUi(setup, (f) => f.includes("Unstage Changes"))
      expect(stagedMenu).not.toContain("Discard Changes")
      setup.mockInput.pressEscape()
      await waitForUi(setup, (f) => !f.includes("Unstage Changes"))

      // Right-click unstaged beta.ts at row 12 -> Stage Changes + Discard Changes...
      await setup.mockMouse.click(4, 12, MouseButtons.RIGHT)
      const unstagedMenu = await waitForUi(
        setup,
        (f) => f.includes("Stage Changes") && f.includes("Discard Changes..."),
      )
      expect(unstagedMenu).toContain("beta.ts")
      expect(unstagedMenu).toContain("▸ Stage Changes")

      // Hovering over the second menu item (row 16) moves the highlight to Discard Changes...
      await setup.mockMouse.moveTo(8, 16)
      const hoveredMenu = await waitForUi(setup, (f) => f.includes("▸ Discard Changes..."))
      expect(hoveredMenu).toContain("▸ Discard Changes...")

      // Trigger discard from menu -> opens DiscardConfirmModal
      setup.mockInput.pressEnter()
      await waitForUi(setup, (f) => f.includes("Discard unstaged changes?"))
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
        if (frame.includes("[WORKING]") && frame.includes("gamma.ts +2 -2") && frame.includes("1/2")) break
        setup.mockInput.pressArrow("down")
        await setup.renderOnce()
      }
      await waitForUi(setup, (f) => f.includes("[WORKING]") && f.includes("gamma.ts +2 -2") && f.includes("[chunk ▾]"))

      // Right-click inside diff pane on chunk 1 -> Stage Chunk & Revert Chunk...
      await setup.mockMouse.click(70, 3, MouseButtons.RIGHT)
      const chunkMenu = await waitForUi(
        setup,
        (f) => f.includes("Chunk 1/2") && f.includes("Stage Chunk") && f.includes("Revert Chunk..."),
      )
      expect(chunkMenu).toContain("▸ Stage Chunk")

      // Stage chunk 1 via 's' -> gamma.ts appears in STAGED CHANGES and keeps 1 chunk in CHANGES
      setup.mockInput.pressKey("s")
      await waitForUi(setup, (f) => f.includes("Staged chunk 1 in gamma.ts"))

      // Open chunk menu via 'm' on remaining unstaged chunk and trigger Revert Chunk... -> confirm modal
      await waitForUi(setup, (f) => f.includes("1/1"))
      setup.mockInput.pressKey("m")
      await waitForUi(setup, (f) => f.includes("Revert Chunk..."))
      setup.mockInput.pressKey("x")
      await waitForUi(setup, (f) => f.includes("Revert chunk 1?"))
      setup.mockInput.pressKey("y")
      await waitForUi(setup, (f) => f.includes("Reverted chunk 1 in gamma.ts"))

      // Switch to staged gamma.ts and test Unstage Chunk
      setup.mockInput.pressKey("h")
      await setup.renderOnce()
      for (let step = 0; step < 8; step++) {
        const frame = setup.captureCharFrame()
        if (frame.includes("[STAGED]") && frame.includes("gamma.ts +1 -1")) break
        setup.mockInput.pressArrow("up")
        await setup.renderOnce()
      }
      await waitForUi(setup, (f) => f.includes("[STAGED]") && f.includes("gamma.ts +1 -1") && f.includes("[chunk ▾]"))
      setup.mockInput.pressKey("m")
      const stagedChunkMenu = await waitForUi(setup, (f) => f.includes("Unstage Chunk"))
      expect(stagedChunkMenu).not.toContain("Revert Chunk")
      setup.mockInput.pressKey("s")
      await waitForUi(setup, (f) => f.includes("Unstaged chunk 1 in gamma.ts"))
      await waitForUi(setup, (f) => f.includes("[WORKING]") && f.includes("gamma.ts +1 -1"))

      // Cmd+z undoes last chunk unstage (re-stages chunk 1), second Cmd+z undoes original chunk stage
      setup.mockInput.pressKey("z", { super: true })
      await waitForUi(setup, (f) => f.includes("Undid unstage of chunk 1 in gamma.ts"))
      await waitForUi(setup, (f) => f.includes("[STAGED]") && f.includes("gamma.ts +1 -1"))

      setup.mockInput.pressKey("z", { super: true })
      await waitForUi(setup, (f) => f.includes("Undid stage of chunk 1 in gamma.ts"))
      await waitForUi(setup, (f) => f.includes("[WORKING]") && f.includes("gamma.ts +1 -1"))

      setup.mockInput.pressKey("z", { super: true })
      await waitForUi(setup, (f) => f.includes("Nothing to undo"))

      const afterRevert = await Bun.file(multiPath).text()
      expect(afterRevert).toContain("const v2 = 200")
      expect(afterRevert).toContain("const v14 = 14\n")
    } finally {
      await setup.dispose()
    }
  })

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
      await waitForUi(setup, (f) => f.includes("[WORKING]") && f.includes("beta.ts") && f.includes("'new'"))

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
        (f) => f.includes("✓ Commit (1 staged)") && f.includes("alpha.ts"),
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
        (f) => f.includes("Committed: feat: ship alpha") && !f.includes("STAGED CHANGES"),
      )

      const logRes = await execGit(repo.root, ["log", "-1", "--pretty=%s"])
      expect(logRes.stdout.trim()).toBe("feat: ship alpha")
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

      // Open Repo Picker with Shift+r ('R'), select submodule packages/sub-ui
      setup.mockInput.pressKey("R")
      await waitForUi(
        setup,
        (f) =>
          f.includes("Switch Repository / Submodule (2)") &&
          f.includes("[SUB] packages/sub-ui"),
      )
      setup.mockInput.pressArrow("down")
      await setup.renderOnce()
      setup.mockInput.pressEnter()

      // View switches to submodule packages/sub-ui and renders sub-widget.ts diff
      await waitForUi(
        setup,
        (f) =>
          f.includes("[submodule]") &&
          f.includes("/packages/sub-ui") &&
          f.includes("sub-widget.ts") &&
          f.includes("from-submodule"),
      )
    } finally {
      await setup.dispose()
    }
  })

  test("renders side-by-side image diff panels and pixels for modified PNG", async () => {
    const makePng = (width: number, height: number, rgb: [number, number, number]): Uint8Array => {
      const crcTable = new Uint32Array(256)
      for (let n = 0; n < 256; n++) {
        let c = n
        for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
        crcTable[n] = c >>> 0
      }
      const crc32 = (buf: Uint8Array): number => {
        let c = 0xffffffff
        for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8)
        return (c ^ 0xffffffff) >>> 0
      }
      const chunk = (type: string, data: Uint8Array): Uint8Array => {
        const out = new Uint8Array(12 + data.length)
        const view = new DataView(out.buffer)
        view.setUint32(0, data.length)
        out.set(Buffer.from(type, "ascii"), 4)
        out.set(data, 8)
        view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
        return out
      }
      const ihdr = new Uint8Array(13)
      const ihdrView = new DataView(ihdr.buffer)
      ihdrView.setUint32(0, width)
      ihdrView.setUint32(4, height)
      ihdr[8] = 8
      ihdr[9] = 2
      const raw = new Uint8Array(height * (1 + width * 3))
      for (let y = 0; y < height; y++) {
        const row = y * (1 + width * 3)
        raw[row] = 0
        for (let x = 0; x < width; x++) {
          raw[row + 1 + x * 3] = rgb[0]
          raw[row + 2 + x * 3] = rgb[1]
          raw[row + 3 + x * 3] = rgb[2]
        }
      }
      const idat = Bun.deflateSync(raw)
      let s1 = 1
      let s2 = 0
      for (let i = 0; i < raw.length; i++) {
        s1 = (s1 + raw[i]!) % 65521
        s2 = (s2 + s1) % 65521
      }
      const zlib = new Uint8Array(2 + idat.length + 4)
      zlib[0] = 0x78
      zlib[1] = 0x9c
      zlib.set(idat, 2)
      new DataView(zlib.buffer).setUint32(2 + idat.length, ((s2 << 16) | s1) >>> 0)
      const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
      const chunks = [sig, chunk("IHDR", ihdr), chunk("IDAT", zlib), chunk("IEND", new Uint8Array(0))]
      const png = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0))
      let off = 0
      for (const c of chunks) {
        png.set(c, off)
        off += c.length
      }
      return png
    }

    const dir = mkdtempSync(join(tmpdir(), "gitty-img-ui-"))
    tempDirs.push(dir)
    await execGit(dir, ["init", "-b", "main"], { readonly: false })
    await execGit(dir, ["config", "user.email", "test@example.com"], { readonly: false })
    await execGit(dir, ["config", "user.name", "Gitty Image Test"], { readonly: false })
    writeFileSync(join(dir, "preview.png"), makePng(8, 8, [220, 40, 40]))
    await execGit(dir, ["add", "preview.png"], { readonly: false })
    await execGit(dir, ["commit", "-m", "init"], { readonly: false })
    writeFileSync(join(dir, "preview.png"), makePng(12, 6, [40, 200, 80]))
    const repo = await resolveRepo(dir)

    const setup = await testRender(<App repo={repo} onExit={() => {}} />, {
      width: 140,
      height: 32,
    })
    try {
      const frame = await waitForUi(
        setup,
        (f) =>
          f.includes("- BEFORE") &&
          f.includes("+ AFTER") &&
          f.includes("8×8 · PNG") &&
          f.includes("12×6 · PNG") &&
          f.includes("[img:auto]") &&
          f.includes("█"),
      )
      expect(frame).not.toContain("Binary file changed")

      // Toggle split -> stacked layout with 'v'
      setup.mockInput.pressKey("v")
      await waitForUi(setup, (f) => f.includes("[unified]") && f.includes("- BEFORE") && f.includes("+ AFTER"))
    } finally {
      await setup.dispose()
    }
  })
  test("command palette searches commands, shows section separators, and runs clicked or submitted command", async () => {
    const repo = await createSampleRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, {
      width: 140,
      height: 32,
    })

    try {
      await waitForUi(setup, (f) => f.includes("[?] command") && f.includes("[split]"))

      // Click '[?] command' in bottom navbar to open command palette
      await setup.mockMouse.click(4, 31, MouseButtons.LEFT)
      const paletteFrame = await waitForUi(
        setup,
        (f) =>
          f.includes("Commands") &&
          f.includes("Navigation") &&
          f.includes("Source Control") &&
          f.includes("Move selection or scroll down"),
      )
      const paletteLines = paletteFrame.split("\n")
      const searchIdx = paletteLines.findIndex((line) => line.includes("Search"))
      const navIdx = paletteLines.findIndex((line) => line.includes("Navigation"))
      const sourceIdx = paletteLines.findIndex((line) => line.includes("Source Control"))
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
      for (let step = 0; step < 20; step++) {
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
      for (let step = 0; step < 20; step++) {
        setup.mockInput.pressArrow("up")
      }
      await waitForUi(
        setup,
        (f) => f.includes("Navigation") && f.includes("Move selection or scroll down"),
      )
      await setup.mockInput.typeText("split / unified")
      const filteredFrame = await waitForUi(
        setup,
        (f) =>
          f.includes("Toggle split / unified diff view") &&
          !f.includes("Move selection or scroll down"),
      )
      const lines = filteredFrame.split("\n")
      const cmdY = lines.findIndex((line) => line.includes("Toggle split / unified diff view"))
      const cmdX = lines[cmdY]!.indexOf("Toggle split / unified diff view")
      await setup.mockMouse.click(cmdX + 2, cmdY, MouseButtons.LEFT)
      await waitForUi(setup, (f) => !f.includes("Toggle split / unified diff view") && f.includes("[unified]"))

      setup.mockInput.pressKey("?")
      await waitForUi(setup, (f) => f.includes("Commands") && f.includes("Navigation"))
      await setup.mockInput.typeText("quit")
      await waitForUi(setup, (f) => f.includes("Quit Gitty") && !f.includes("Move selection"))
      setup.mockInput.pressEnter()
    } finally {
      await setup.dispose()
    }
  })
})
