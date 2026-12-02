import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { deflateSync } from "node:zlib"
import { execGit } from "../src/git/exec"
import { loadFilePatch } from "../src/git/patch"
import { loadRefFiles, loadWorkingFiles } from "../src/git/status"

const tempDirs: string[] = []

afterEach(() => {
  while (tempDirs.length > 0) rmSync(tempDirs.pop()!, { recursive: true, force: true })
})

function makePng(rgb: [number, number, number]): Buffer {
  const crc32 = (bytes: Buffer) => {
    let crc = 0xffffffff
    for (const byte of bytes) {
      crc ^= byte
      for (let bit = 0; bit < 8; bit++) crc = (crc & 1) !== 0 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1
    }
    return (crc ^ 0xffffffff) >>> 0
  }
  const chunk = (type: string, data: Buffer) => {
    const header = Buffer.alloc(8)
    header.writeUInt32BE(data.length)
    header.write(type, 4, "ascii")
    const body = Buffer.concat([header.subarray(4), data])
    const checksum = Buffer.alloc(4)
    checksum.writeUInt32BE(crc32(body))
    return Buffer.concat([header.subarray(0, 4), body, checksum])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(1, 0)
  ihdr.writeUInt32BE(1, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(Buffer.from([0, ...rgb]))),
    chunk("IEND", Buffer.alloc(0)),
  ])
}

describe("binary commit-to-working comparison", () => {
  test("loads committed image bytes against changed working-tree bytes for single SHA source", async () => {
    const root = mkdtempSync(join(tmpdir(), "gitty-binary-test-"))
    tempDirs.push(root)
    const imagePath = join(root, "image.png")
    const beforeBytes = makePng([255, 0, 0])
    const afterBytes = makePng([0, 255, 0])

    await execGit(root, ["init", "-b", "main"], { readonly: false })
    await execGit(root, ["config", "user.email", "test@example.com"], { readonly: false })
    await execGit(root, ["config", "user.name", "Gitty Binary Test"], { readonly: false })
    writeFileSync(imagePath, beforeBytes)
    await execGit(root, ["add", "image.png"], { readonly: false })
    await execGit(root, ["commit", "-m", "add image"], { readonly: false })
    const sha = (await execGit(root, ["rev-parse", "HEAD"])).stdout.trim()
    writeFileSync(imagePath, afterBytes)

    const workingEntry = (await loadWorkingFiles(root)).find((entry) => entry.path === "image.png")
    expect(workingEntry?.binary).toBe(true)

    const source = { mode: "ref" as const, ref: sha, range: sha, label: "commit ↔ Working Tree", kind: "commit" as const }
    const entries = await loadRefFiles(root, source)
    expect(entries).toHaveLength(1)
    expect(entries[0]?.binary).toBe(true)

    const patch = await loadFilePatch(root, entries[0]!, source)
    expect(patch.binary).toBe(true)
    expect(patch.imageDiff?.before?.bytes).toEqual(Uint8Array.from(beforeBytes))
    expect(patch.imageDiff?.after?.bytes).toEqual(Uint8Array.from(afterBytes))
    expect(patch.imageDiff?.before?.bytes).not.toEqual(patch.imageDiff?.after?.bytes)
  })
})
