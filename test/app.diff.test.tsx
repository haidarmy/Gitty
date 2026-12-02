import { testRender } from "@opentui/react/test-utils"
import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { App } from "../src/App"
import { execGit, resolveRepo } from "../src/git/exec"
import { cleanupTestHarness, tempDirs, waitForUi } from "./helpers"

afterEach(cleanupTestHarness)

describe("App TUI integration", () => {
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
          f.includes("- Before") &&
          f.includes("+ After") &&
          f.includes("8×8 · PNG") &&
          f.includes("12×6 · PNG") &&
          f.includes("image auto") &&
          f.includes("█"),
      )
      expect(frame).not.toContain("Binary file changed")

      // Toggle split -> stacked layout with 'v'
      setup.mockInput.pressKey("v")
      await waitForUi(setup, (f) => f.split("\n").findIndex((l) => l.includes("- Before")) !== f.split("\n").findIndex((l) => l.includes("+ After")))
    } finally {
      await setup.dispose()
    }
  })
})
