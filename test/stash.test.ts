import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { execGit } from "../src/git/exec"
import { loadFilePatch } from "../src/git/patch"
import {
  applyStash,
  applyStashFile,
  dropStash,
  formatStashLabel,
  loadStashes,
  loadStashFiles,
  popStash,
  renameStash,
} from "../src/git/stash"

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "gitty-stash-test-"))
  tempDirs.push(dir)
  return dir
}

async function initTempRepo(): Promise<string> {
  const dir = makeTempDir()
  await execGit(dir, ["init", "-b", "main"], { readonly: false })
  await execGit(dir, ["config", "user.email", "test@example.com"], { readonly: false })
  await execGit(dir, ["config", "user.name", "Gitty Stash Test"], { readonly: false })
  return dir
}

function makePng(width: number, height: number, rgb: [number, number, number]): Uint8Array {
  const crcTable = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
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
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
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
  const stride = 1 + width * 3
  const raw = new Uint8Array(stride * height)
  for (let y = 0; y < height; y++) {
    const row = y * stride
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

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    rmSync(dir, { recursive: true, force: true })
  }
})

describe("git stash layer", () => {
  test("loadStashes returns [] when empty and lists multiple stashes in order", async () => {
    const dir = await initTempRepo()
    writeFileSync(join(dir, "base.txt"), "one\n")
    await execGit(dir, ["add", "."], { readonly: false })
    await execGit(dir, ["commit", "-m", "init"], { readonly: false })

    expect(await loadStashes(dir)).toEqual([])

    writeFileSync(join(dir, "base.txt"), "two\n")
    await execGit(dir, ["stash", "push", "-m", "first wip"], { readonly: false })

    writeFileSync(join(dir, "base.txt"), "three\n")
    await execGit(dir, ["stash", "push", "-m", "second wip"], { readonly: false })

    const stashes = await loadStashes(dir)
    expect(stashes).toHaveLength(2)
    expect(stashes[0]!.index).toBe(0)
    expect(stashes[0]!.ref).toBe("stash@{0}")
    expect(stashes[0]!.message).toContain("second wip")
    expect(stashes[0]!.oid.length).toBeGreaterThanOrEqual(40)
    expect(stashes[0]!.relTime.length).toBeGreaterThan(0)
    expect(stashes[1]!.index).toBe(1)
    expect(stashes[1]!.ref).toBe("stash@{1}")
    expect(stashes[1]!.message).toContain("first wip")
  })

  test("loadStashFiles, loadFilePatch, and binary imageDiff work for tracked and untracked (-u) stash entries", async () => {
    const dir = await initTempRepo()
    writeFileSync(join(dir, "tracked.ts"), "export const v = 1\n")
    writeFileSync(join(dir, "logo.png"), makePng(2, 2, [255, 0, 0]))
    await execGit(dir, ["add", "."], { readonly: false })
    await execGit(dir, ["commit", "-m", "init"], { readonly: false })

    writeFileSync(join(dir, "tracked.ts"), "export const v = 2\n")
    writeFileSync(join(dir, "logo.png"), makePng(4, 3, [0, 255, 0]))
    writeFileSync(join(dir, "notes.txt"), "untracked note\n")
    writeFileSync(join(dir, "extra.png"), makePng(3, 5, [0, 0, 255]))
    await execGit(dir, ["stash", "push", "-u", "-m", "with untracked"], { readonly: false })

    const [stash] = await loadStashes(dir)
    const source = {
      mode: "stash" as const,
      ref: stash!.ref,
      oid: stash!.oid,
      label: formatStashLabel(stash!),
    }

    const entries = await loadStashFiles(dir, source)
    const tracked = entries.find((e) => e.path === "tracked.ts")!
    const trackedImg = entries.find((e) => e.path === "logo.png")!
    const untracked = entries.find((e) => e.path === "notes.txt")!
    const untrackedImg = entries.find((e) => e.path === "extra.png")!

    expect(tracked.section).toBe("changes")
    expect(tracked.status).toBe("M")
    expect(untracked.section).toBe("untracked")
    expect(untracked.status).toBe("?")

    const trackedPatch = await loadFilePatch(dir, tracked, source)
    expect(trackedPatch.patch).toContain("+export const v = 2")
    expect(trackedPatch.patch).toContain("-export const v = 1")

    const untrackedPatch = await loadFilePatch(dir, untracked, source)
    expect(untrackedPatch.patch).toContain("+untracked note")

    const trackedImgPatch = await loadFilePatch(dir, trackedImg, source)
    expect(trackedImgPatch.binary).toBe(true)
    expect(trackedImgPatch.imageDiff?.before?.info).toMatchObject({ width: 2, height: 2, format: "png" })
    expect(trackedImgPatch.imageDiff?.after?.info).toMatchObject({ width: 4, height: 3, format: "png" })

    const untrackedImgPatch = await loadFilePatch(dir, untrackedImg, source)
    expect(untrackedImgPatch.binary).toBe(true)
    expect(untrackedImgPatch.imageDiff?.before).toBeUndefined()
    expect(untrackedImgPatch.imageDiff?.after?.info).toMatchObject({ width: 3, height: 5, format: "png" })
  })

  test("applyStashFile restores only selected tracked, untracked, binary, and renamed paths", async () => {
    const dir = await initTempRepo()
    const binaryBase = new Uint8Array([0, 1, 2, 255])
    const binaryStashed = new Uint8Array([7, 8, 9, 10, 11])
    writeFileSync(join(dir, "alpha.txt"), "alpha base\n")
    writeFileSync(join(dir, "second.txt"), "second base\n")
    writeFileSync(join(dir, "binary.bin"), binaryBase)
    const renameBase = Array.from({ length: 8 }, (_, index) => `line ${index}\n`).join("")
    writeFileSync(join(dir, "rename-old.txt"), renameBase)
    await execGit(dir, ["add", "."], { readonly: false })
    await execGit(dir, ["commit", "-m", "init"], { readonly: false })

    writeFileSync(join(dir, "alpha.txt"), "alpha stashed\n")
    writeFileSync(join(dir, "second.txt"), "second stashed\n")
    writeFileSync(join(dir, "binary.bin"), binaryStashed)
    renameSync(join(dir, "rename-old.txt"), join(dir, "rename-new.txt"))
    writeFileSync(join(dir, "rename-new.txt"), renameBase.replace("line 4\n", "changed line\n"))
    await execGit(dir, ["add", "-A"], { readonly: false })
    writeFileSync(join(dir, "extra.txt"), "untracked stashed\n")
    await execGit(dir, ["stash", "push", "-u", "-m", "file changes"], { readonly: false })

    const [stash] = await loadStashes(dir)
    const source = {
      mode: "stash" as const,
      ref: stash!.ref,
      oid: stash!.oid,
      label: formatStashLabel(stash!),
    }
    const entries = await loadStashFiles(dir, source)
    const alpha = entries.find((entry) => entry.path === "alpha.txt")!
    const second = entries.find((entry) => entry.path === "second.txt")!
    const binary = entries.find((entry) => entry.path === "binary.bin")!
    const untracked = entries.find((entry) => entry.path === "extra.txt")!
    const renamed = entries.find((entry) => entry.path === "rename-new.txt")!
    expect(renamed.oldPath).toBe("rename-old.txt")

    writeFileSync(join(dir, "staged.txt"), "staged content\n")
    await execGit(dir, ["add", "--", "staged.txt"], { readonly: false })
    const indexBefore = (await execGit(dir, ["write-tree"])).stdout.trim()

    await applyStashFile(dir, source, alpha)
    expect(readFileSync(join(dir, "alpha.txt"), "utf8")).toBe("alpha stashed\n")
    expect(readFileSync(join(dir, "second.txt"), "utf8")).toBe("second base\n")
    expect(readFileSync(join(dir, "binary.bin"))).toEqual(Buffer.from(binaryBase))
    expect(() => readFileSync(join(dir, "extra.txt"))).toThrow()

    await applyStashFile(dir, source, untracked)
    expect(readFileSync(join(dir, "extra.txt"), "utf8")).toBe("untracked stashed\n")
    await applyStashFile(dir, source, binary)
    expect(readFileSync(join(dir, "binary.bin"))).toEqual(Buffer.from(binaryStashed))
    await applyStashFile(dir, source, renamed)
    expect(() => readFileSync(join(dir, "rename-old.txt"))).toThrow()
    expect(readFileSync(join(dir, "rename-new.txt"), "utf8")).toBe(renameBase.replace("line 4\n", "changed line\n"))

    writeFileSync(join(dir, "second.txt"), "local overlapping edit\n")
    await expect(applyStashFile(dir, source, second)).rejects.toThrow()
    expect(readFileSync(join(dir, "second.txt"), "utf8")).toBe("local overlapping edit\n")
    expect((await execGit(dir, ["write-tree"])).stdout.trim()).toBe(indexBefore)
    expect(await loadStashes(dir)).toHaveLength(1)
  })

  test("applyStash and popStash handle clean restore and conflict detection", async () => {
    const dir = await initTempRepo()
    writeFileSync(join(dir, "file.txt"), "base\n")
    await execGit(dir, ["add", "."], { readonly: false })
    await execGit(dir, ["commit", "-m", "init"], { readonly: false })

    writeFileSync(join(dir, "file.txt"), "stashed\n")
    await execGit(dir, ["stash", "push", "-m", "clean change"], { readonly: false })

    const [stash] = await loadStashes(dir)
    expect(await applyStash(dir, stash!)).toEqual({ conflicted: false })
    expect(readFileSync(join(dir, "file.txt"), "utf8")).toBe("stashed\n")
    expect(await loadStashes(dir)).toHaveLength(1)

    await execGit(dir, ["checkout", "--", "file.txt"], { readonly: false })
    expect(await popStash(dir, stash!)).toEqual({ conflicted: false })
    expect(readFileSync(join(dir, "file.txt"), "utf8")).toBe("stashed\n")
    expect(await loadStashes(dir)).toHaveLength(0)

    // Now test conflict case for both apply and pop
    await execGit(dir, ["checkout", "--", "file.txt"], { readonly: false })
    writeFileSync(join(dir, "file.txt"), "stash line\n")
    await execGit(dir, ["stash", "push", "-m", "conflict stash"], { readonly: false })
    writeFileSync(join(dir, "file.txt"), "main line\n")
    await execGit(dir, ["add", "."], { readonly: false })
    await execGit(dir, ["commit", "-m", "diverge"], { readonly: false })

    const [conflictStash] = await loadStashes(dir)
    expect(await applyStash(dir, conflictStash!)).toEqual({ conflicted: true })
    const unmergedAfterApply = await execGit(dir, ["ls-files", "-u"])
    expect(unmergedAfterApply.stdout.trim().length).toBeGreaterThan(0)

    await execGit(dir, ["reset", "--hard", "HEAD"], { readonly: false })
    expect(await popStash(dir, conflictStash!)).toEqual({ conflicted: true })
    // Git preserves the stash entry when pop conflicts
    expect(await loadStashes(dir)).toHaveLength(1)
  })

  test("renameStash updates message via porcelain without losing contents and rejects blank names", async () => {
    const dir = await initTempRepo()
    writeFileSync(join(dir, "a.txt"), "0\n")
    await execGit(dir, ["add", "."], { readonly: false })
    await execGit(dir, ["commit", "-m", "init"], { readonly: false })

    writeFileSync(join(dir, "a.txt"), "first\n")
    await execGit(dir, ["stash", "push", "-m", "old first"], { readonly: false })

    writeFileSync(join(dir, "a.txt"), "second\n")
    await execGit(dir, ["stash", "push", "-m", "keep second"], { readonly: false })

    const before = await loadStashes(dir)
    const target = before[1]!

    await expect(renameStash(dir, target, "   \n  ")).rejects.toThrow("cannot be empty")

    const cleaned = await renameStash(dir, target, "  renamed\n  stash  ")
    expect(cleaned).toBe("renamed stash")

    const after = await loadStashes(dir)
    expect(after).toHaveLength(2)
    expect(after[0]!.message).toBe("renamed stash")
    expect(after[1]!.message).toContain("keep second")

    // Also rename stash@{0} (where refs/stash already points to target)
    await renameStash(dir, after[0]!, "renamed top")
    const afterTop = await loadStashes(dir)
    expect(afterTop).toHaveLength(2)
    expect(afterTop[0]!.message).toBe("renamed top")
    expect(afterTop[1]!.message).toContain("keep second")
    const renamedFiles = await loadStashFiles(dir, {
      mode: "stash",
      ref: afterTop[0]!.ref,
      oid: afterTop[0]!.oid,
      label: formatStashLabel(afterTop[0]!),
    })
    expect(renamedFiles.map((f) => f.path)).toEqual(["a.txt"])
    const renamedPatch = await loadFilePatch(dir, renamedFiles[0]!, {
      mode: "stash",
      ref: afterTop[0]!.ref,
      oid: afterTop[0]!.oid,
      label: formatStashLabel(afterTop[0]!),
    })
    expect(renamedPatch.patch).toContain("+first")
  })

  test("dropStash deletes entry and rejects stale oid", async () => {
    const dir = await initTempRepo()
    writeFileSync(join(dir, "a.txt"), "0\n")
    await execGit(dir, ["add", "."], { readonly: false })
    await execGit(dir, ["commit", "-m", "init"], { readonly: false })

    writeFileSync(join(dir, "a.txt"), "1\n")
    await execGit(dir, ["stash", "push", "-m", "drop me"], { readonly: false })

    const [stash] = await loadStashes(dir)
    await expect(
      dropStash(dir, { ...stash!, oid: "0000000000000000000000000000000000000000" }),
    ).rejects.toThrow("changed on disk")

    await dropStash(dir, stash!)
    expect(await loadStashes(dir)).toEqual([])
  })
})
