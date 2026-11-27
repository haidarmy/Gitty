import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, unlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { discardFile, stageFile } from "../src/git/actions"
import {
  loadConflictFile,
  loadMergeState,
  resetConflictMarkers,
  resolveNonMarkerConflict,
  writeResolvedFile,
} from "../src/git/conflicts"
import { execGit, resolveRepo } from "../src/git/exec"
import { loadWorkingFiles } from "../src/git/status"
import {
  applyAllConflictResolutions,
  applyConflictResolution,
  computeInlineConflictRowOffsets,
  hasConflictMarkers,
  parseConflictMarkers,
} from "../src/tree/conflicts"

const tempDirs: string[] = []

async function initTempRepo(): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), "gitty-conflict-test-"))
  tempDirs.push(dir)
  await execGit(dir, ["init", "-b", "main"], { readonly: false })
  await execGit(dir, ["config", "user.email", "test@example.com"], { readonly: false })
  await execGit(dir, ["config", "user.name", "Gitty Conflict Test"], { readonly: false })
  return dir
}

function makePng(width: number, height: number, rgb: [number, number, number]): Uint8Array {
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
  const total = chunks.reduce((n, c) => n + c.length, 0)
  const png = new Uint8Array(total)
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

describe("conflict marker parser, merger, and scroll math", () => {
  test("parses standard 2-way and diff3 conflicts and resolves per-region and bulk choices", () => {
    const sample = [
      "const header = true",
      "<<<<<<< HEAD",
      "const mode = 'current'",
      "||||||| merged common ancestors",
      "const mode = 'base'",
      "=======",
      "const mode = 'incoming-1'",
      "const extra = 'incoming-2'",
      ">>>>>>> feature/login",
      "const middle = 0",
      "<<<<<<< HEAD",
      "const count = 10",
      "=======",
      "const count = 20",
      ">>>>>>> feature/login",
      "export default mode",
      "",
    ].join("\n")

    expect(hasConflictMarkers(sample)).toBe(true)
    const parsed = parseConflictMarkers(sample)
    expect(parsed.eol).toBe("\n")
    expect(parsed.trailingNewline).toBe(true)
    expect(parsed.regions.length).toBe(2)

    const r0 = parsed.regions[0]!
    expect(r0.currentLabel).toBe("HEAD")
    expect(r0.baseLabel).toBe("merged common ancestors")
    expect(r0.incomingLabel).toBe("feature/login")
    expect(r0.currentLines).toEqual(["const mode = 'current'"])
    expect(r0.baseLines).toEqual(["const mode = 'base'"])
    expect(r0.incomingLines).toEqual(["const mode = 'incoming-1'", "const extra = 'incoming-2'"])

    const r1 = parsed.regions[1]!
    expect(r1.baseLines).toBeUndefined()
    expect(r1.currentLines).toEqual(["const count = 10"])
    expect(r1.incomingLines).toEqual(["const count = 20"])

    // Verify exact inline scroll offsets
    const offsets = computeInlineConflictRowOffsets(parsed)
    // Region 0 starts after 1 common line -> row 1
    // Region 0 block rows: 1(div)+1(act)+1(curHdr)+1(cur)+1(baseHdr)+1(base)+1(sep)+2(inc)+1(incFtr) = 10 rows
    // Followed by 1 common line ("const middle = 0") -> Region 1 starts at 1 + 10 + 1 = 12
    expect(offsets).toEqual([1, 12])

    // Resolve region 0 with base
    const afterR0Base = applyConflictResolution(parsed, 0, "base")
    const parsedAfter0 = parseConflictMarkers(afterR0Base)
    expect(parsedAfter0.regions.length).toBe(1)
    expect(afterR0Base).toContain("const mode = 'base'\nconst middle = 0")

    // Resolve remaining region with both-reverse
    const afterAll = applyConflictResolution(parsedAfter0, 0, "both-reverse")
    expect(hasConflictMarkers(afterAll)).toBe(false)
    expect(afterAll).toBe(
      [
        "const header = true",
        "const mode = 'base'",
        "const middle = 0",
        "const count = 20",
        "const count = 10",
        "export default mode",
        "",
      ].join("\n"),
    )

    // Bulk resolve all incoming
    const bulkIncoming = applyAllConflictResolutions(parsed, "incoming")
    expect(hasConflictMarkers(bulkIncoming)).toBe(false)
    expect(bulkIncoming).toBe(
      [
        "const header = true",
        "const mode = 'incoming-1'",
        "const extra = 'incoming-2'",
        "const middle = 0",
        "const count = 20",
        "export default mode",
        "",
      ].join("\n"),
    )
  })

  test("preserves CRLF, missing trailing newline, and unclosed malformed markers without data loss", () => {
    const crlfSample = "top\r\n<<<<<<< HEAD\r\na\r\n=======\r\nb\r\n>>>>>>> branch"
    expect(hasConflictMarkers(crlfSample)).toBe(true)
    const parsed = parseConflictMarkers(crlfSample)
    expect(parsed.eol).toBe("\r\n")
    expect(parsed.trailingNewline).toBe(false)
    expect(parsed.regions.length).toBe(1)

    const resolved = applyConflictResolution(parsed, 0, "both")
    expect(resolved).toBe("top\r\na\r\nb")

    // Unclosed marker at EOF stays in common segment so text is preserved verbatim
    const unclosed = "line1\n<<<<<<< HEAD\norphan line\n======="
    const unclosedParsed = parseConflictMarkers(unclosed)
    expect(unclosedParsed.regions.length).toBe(0)
    expect(applyAllConflictResolutions(unclosedParsed, "current")).toBe(unclosed)
  })
})

describe("git merge conflict state, loading, and resolution", () => {
  test("detects UU merge conflict, loads stages 1/2/3, resolves manually, and resets markers", async () => {
    const dir = await initTempRepo()
    const filePath = join(dir, "service.ts")
    writeFileSync(filePath, "export const port = 3000\nexport const host = 'localhost'\n")
    await execGit(dir, ["add", "service.ts"], { readonly: false })
    await execGit(dir, ["commit", "-m", "base"], { readonly: false })

    await execGit(dir, ["checkout", "-b", "feature"], { readonly: false })
    writeFileSync(filePath, "export const port = 4000\nexport const host = '0.0.0.0'\n")
    await execGit(dir, ["commit", "-am", "feature change"], { readonly: false })

    await execGit(dir, ["checkout", "main"], { readonly: false })
    writeFileSync(filePath, "export const port = 5000\nexport const host = '127.0.0.1'\n")
    await execGit(dir, ["commit", "-am", "main change"], { readonly: false })

    const mergeRes = await execGit(dir, ["merge", "feature"], {
      readonly: false,
      allowExitCodes: [0, 1],
    })
    expect(mergeRes.exitCode).toBe(1)

    const mergeState = await loadMergeState(dir)
    expect(mergeState).toEqual({ kind: "merge", incomingLabel: "feature" })

    const repo = await resolveRepo(dir)
    expect(repo.mergeState).toEqual({ kind: "merge", incomingLabel: "feature" })

    const files = await loadWorkingFiles(dir)
    expect(files.length).toBe(1)
    const entry = files[0]!
    expect(entry.id).toBe("conflicts:service.ts")
    expect(entry.section).toBe("conflicts")
    expect(entry.status).toBe("U")
    expect(entry.conflictCode).toBe("UU")

    const loaded = await loadConflictFile(dir, entry)
    expect(loaded.conflictCode).toBe("UU")
    expect(loaded.worktreeExists).toBe(true)
    expect(loaded.binary).toBe(false)
    expect(loaded.parsed.regions.length).toBe(1)
    expect(loaded.stages.hasBase).toBe(true)
    expect(loaded.stages.hasCurrent).toBe(true)
    expect(loaded.stages.hasIncoming).toBe(true)
    expect(loaded.stages.baseText).toContain("port = 3000")
    expect(loaded.stages.currentText).toContain("port = 5000")
    expect(loaded.stages.incomingText).toContain("port = 4000")

    // Resolve in worktree without staging
    const resolvedText = applyConflictResolution(loaded.parsed, 0, "current")
    await writeResolvedFile(dir, entry.path, resolvedText)

    // Still in MERGE CHANGES until staged
    const beforeStage = await loadWorkingFiles(dir)
    expect(beforeStage[0]?.section).toBe("conflicts")

    // Reset conflict markers via discardFile / resetConflictMarkers
    await discardFile(dir, entry)
    const afterReset = await loadConflictFile(dir, entry)
    expect(afterReset.parsed.regions.length).toBe(1)
    expect(hasConflictMarkers(afterReset.worktreeText)).toBe(true)

    // Resolve again and stage
    await writeResolvedFile(dir, entry.path, resolvedText)
    await stageFile(dir, entry.path)
    const afterStage = await loadWorkingFiles(dir)
    expect(afterStage.some((f) => f.section === "conflicts")).toBe(false)
  })

  test("handles DU delete/modify conflict and binary PNG UU conflict", async () => {
    const dir = await initTempRepo()
    writeFileSync(join(dir, "doc.txt"), "initial doc\n")
    writeFileSync(join(dir, "icon.png"), makePng(4, 4, [100, 100, 100]))
    await execGit(dir, ["add", "."], { readonly: false })
    await execGit(dir, ["commit", "-m", "base"], { readonly: false })

    await execGit(dir, ["checkout", "-b", "incoming-branch"], { readonly: false })
    writeFileSync(join(dir, "doc.txt"), "incoming modified doc\n")
    writeFileSync(join(dir, "icon.png"), makePng(8, 6, [20, 220, 40]))
    await execGit(dir, ["commit", "-am", "incoming updates"], { readonly: false })

    await execGit(dir, ["checkout", "main"], { readonly: false })
    unlinkSync(join(dir, "doc.txt"))
    writeFileSync(join(dir, "icon.png"), makePng(6, 6, [220, 40, 20]))
    await execGit(dir, ["commit", "-am", "main delete doc and update icon"], { readonly: false })

    await execGit(dir, ["merge", "incoming-branch"], {
      readonly: false,
      allowExitCodes: [0, 1],
    })

    const files = await loadWorkingFiles(dir)
    const docEntry = files.find((f) => f.path === "doc.txt")!
    const pngEntry = files.find((f) => f.path === "icon.png")!
    expect(docEntry.section).toBe("conflicts")
    expect(docEntry.conflictCode).toBe("DU")
    expect(pngEntry.section).toBe("conflicts")
    expect(pngEntry.conflictCode).toBe("UU")

    const loadedDoc = await loadConflictFile(dir, docEntry)
    expect(loadedDoc.stages.hasBase).toBe(true)
    expect(loadedDoc.stages.hasCurrent).toBe(false)
    expect(loadedDoc.stages.hasIncoming).toBe(true)

    // Take incoming on DU conflict leaves file in worktree unstaged
    const outcome = await resolveNonMarkerConflict(dir, docEntry, "incoming", loadedDoc.stages)
    expect(outcome).toBe("unstaged")
    expect(await Bun.file(join(dir, "doc.txt")).text()).toBe("incoming modified doc\n")
    await stageFile(dir, "doc.txt")

    // Inspect binary PNG conflict stages & imageDiff
    const loadedPng = await loadConflictFile(dir, pngEntry)
    expect(loadedPng.binary).toBe(true)
    expect(loadedPng.stages.imageDiff?.before?.info?.width).toBe(6)
    expect(loadedPng.stages.imageDiff?.after?.info?.width).toBe(8)

    // Resolve binary PNG conflict choosing current, then stage
    const pngOutcome = await resolveNonMarkerConflict(dir, pngEntry, "current", loadedPng.stages)
    expect(pngOutcome).toBe("unstaged")
    await stageFile(dir, "icon.png")

    const remainingConflicts = (await loadWorkingFiles(dir)).filter(
      (f) => f.section === "conflicts",
    )
    expect(remainingConflicts.length).toBe(0)
  })
})
