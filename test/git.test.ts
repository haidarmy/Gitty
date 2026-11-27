import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { NotAGitRepoError } from "../src/git/types"
import { execGit, resolveRepo } from "../src/git/exec"
import { loadRefFiles, loadWorkingFiles } from "../src/git/status"
import { loadFilePatch } from "../src/git/patch"
import { loadRefs } from "../src/git/refs"
import {
  discardFile,
  openInEditor,
  parseEditorCommand,
  resolveEditorCommand,
  resolveRevealCommand,
  revealInFileManager,
  revertChunk,
  stageAll,
  stageChunk,
  stageFile,
  unstageAll,
  unstageChunk,
  unstageFile,
} from "../src/git/actions"
import { loadWorkspaceRepos } from "../src/git/workspace"
import { shouldHandleWatchEvent } from "../src/git/watch"
import { computeDiffChunks } from "../src/tree/chunks"

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "gitty-test-"))
  tempDirs.push(dir)
  return dir
}

async function initTempRepo(): Promise<string> {
  const dir = makeTempDir()
  await execGit(dir, ["init", "-b", "main"], { readonly: false })
  await execGit(dir, ["config", "user.email", "test@example.com"], { readonly: false })
  await execGit(dir, ["config", "user.name", "Gitty Test"], { readonly: false })
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    rmSync(dir, { recursive: true, force: true })
  }
})

test("openInEditor launches configured editor and restores renderer", async () => {
  const root = makeTempDir()
  const file = join(root, "file.ts")
  const script = join(root, "editor.js")
  const marker = join(root, "opened-path")
  writeFileSync(file, "content")
  writeFileSync(
    script,
    "import { writeFileSync } from 'node:fs'; writeFileSync(process.env.GITTY_EDITOR_MARKER, process.argv[2])",
  )
  const previousVisual = process.env.VISUAL
  const previousMarker = process.env.GITTY_EDITOR_MARKER
  const events: string[] = []
  process.env.VISUAL = `${process.execPath} ${script}`
  process.env.GITTY_EDITOR_MARKER = marker
  try {
    const mockRenderer = {
      isRunning: false,
      suspend: async () => { events.push("suspend") },
      resume: async () => { events.push("resume") },
    }
    await openInEditor(root, "file.ts", mockRenderer)
    expect(await Bun.file(marker).text()).toBe(file)
    expect(events).toEqual(["suspend", "resume"])
    expect(parseEditorCommand("'editor path' --wait")).toEqual(["editor path", "--wait"])
  } finally {
    if (previousVisual === undefined) delete process.env.VISUAL
    else process.env.VISUAL = previousVisual
    if (previousMarker === undefined) delete process.env.GITTY_EDITOR_MARKER
    else process.env.GITTY_EDITOR_MARKER = previousMarker
  }
})

test("resolveEditorCommand prefers VISUAL, EDITOR, core.editor, VS Code, then vi", async () => {
  const repoDir = await initTempRepo()
  const prevVisual = process.env.VISUAL
  const prevEditor = process.env.EDITOR
  const prevSsh = process.env.SSH_CONNECTION
  try {
    process.env.VISUAL = "nano -w"
    process.env.EDITOR = "vim"
    expect(await resolveEditorCommand(repoDir)).toEqual(["nano", "-w"])

    delete process.env.VISUAL
    expect(await resolveEditorCommand(repoDir)).toEqual(["vim"])

    delete process.env.EDITOR
    await execGit(repoDir, ["config", "core.editor", "nvim -u NONE"], { readonly: false })
    expect(await resolveEditorCommand(repoDir)).toEqual(["nvim", "-u", "NONE"])

    await execGit(repoDir, ["config", "--unset", "core.editor"], { readonly: false })
    delete process.env.SSH_CONNECTION
    expect(await resolveEditorCommand(repoDir)).toEqual(Bun.which("code") ? ["code", "--wait"] : ["vi"])

    process.env.SSH_CONNECTION = "1"
    expect(await resolveEditorCommand(repoDir)).toEqual(["vi"])
  } finally {
    if (prevVisual === undefined) delete process.env.VISUAL
    else process.env.VISUAL = prevVisual
    if (prevEditor === undefined) delete process.env.EDITOR
    else process.env.EDITOR = prevEditor
    if (prevSsh === undefined) delete process.env.SSH_CONNECTION
    else process.env.SSH_CONNECTION = prevSsh
  }
})

test("resolveRevealCommand targets macOS Finder, Windows Explorer, and Linux xdg-open", async () => {
  const root = makeTempDir()
  const file = join(root, "src", "app.ts")
  expect(resolveRevealCommand(file, true, "darwin")).toEqual(["open", "-g", "-R", file])
  expect(resolveRevealCommand(file, false, "darwin")).toEqual(["open", "-g", join(root, "src")])
  expect(resolveRevealCommand(file, true, "win32")).toEqual(["explorer", `/select,${file}`])
  expect(resolveRevealCommand(file, false, "win32")).toEqual(["explorer", join(root, "src")])
  expect(resolveRevealCommand(file, true, "linux")).toEqual(["xdg-open", join(root, "src")])
  await expect(revealInFileManager(root, "../outside.ts")).rejects.toThrow("outside repo root")
})

describe("git layer", () => {
  test("resolveRepo throws NotAGitRepoError outside git repository", async () => {
    const dir = makeTempDir()
    await expect(resolveRepo(dir)).rejects.toBeInstanceOf(NotAGitRepoError)
  })

  test("dual staged + unstaged file yields two entries with distinct patches", async () => {
    const repoDir = await initTempRepo()
    const filePath = join(repoDir, "app.ts")
    writeFileSync(filePath, "export const a = 1\n")
    await execGit(repoDir, ["add", "app.ts"], { readonly: false })
    await execGit(repoDir, ["commit", "-m", "initial"], { readonly: false })

    // Stage one edit
    writeFileSync(filePath, "export const a = 2\n")
    await stageFile(repoDir, "app.ts")

    // Make a second unstaged edit
    writeFileSync(filePath, "export const a = 3\nexport const b = 4\n")

    const files = await loadWorkingFiles(repoDir)
    const stagedEntry = files.find((f) => f.id === "staged:app.ts")
    const unstagedEntry = files.find((f) => f.id === "changes:app.ts")

    expect(stagedEntry).toBeDefined()
    expect(unstagedEntry).toBeDefined()

    const stagedPatch = await loadFilePatch(repoDir, stagedEntry!, { mode: "working" })
    const unstagedPatch = await loadFilePatch(repoDir, unstagedEntry!, { mode: "working" })

    expect(stagedPatch.patch).toContain("+export const a = 2")
    expect(unstagedPatch.patch).toContain("+export const a = 3")
    expect(unstagedPatch.patch).toContain("+export const b = 4")
  })

  test("untracked text vs binary detection and unified diff generation", async () => {
    const repoDir = await initTempRepo()
    writeFileSync(join(repoDir, "hello.txt"), "line one\nline two\n")
    writeFileSync(join(repoDir, "blob.bin"), new Uint8Array([0x89, 0x50, 0x00, 0x4e]))

    const files = await loadWorkingFiles(repoDir)
    const txt = files.find((f) => f.path === "hello.txt")
    const bin = files.find((f) => f.path === "blob.bin")

    expect(txt).toBeDefined()
    expect(txt?.section).toBe("untracked")
    expect(txt?.additions).toBe(2)
    expect(txt?.binary).toBe(false)

    expect(bin).toBeDefined()
    expect(bin?.binary).toBe(true)

    const txtPatch = await loadFilePatch(repoDir, txt!, { mode: "working" })
    expect(txtPatch.binary).toBe(false)
    expect(txtPatch.patch).toContain("+line one")
    expect(txtPatch.patch).toContain("+line two")
  })

  test("stage, unstage, stageAll, unstageAll, and discardFile mutations", async () => {
    const repoDir = await initTempRepo()
    const trackedPath = join(repoDir, "tracked.ts")
    writeFileSync(trackedPath, "const x = 1\n")
    await execGit(repoDir, ["add", "tracked.ts"], { readonly: false })
    await execGit(repoDir, ["commit", "-m", "init"], { readonly: false })

    // Modify tracked & create untracked
    writeFileSync(trackedPath, "const x = 99\n")
    const untrackedPath = join(repoDir, "temp.txt")
    writeFileSync(untrackedPath, "scratch\n")

    // Stage and unstage single file
    await stageFile(repoDir, "tracked.ts")
    let files = await loadWorkingFiles(repoDir)
    const stagedTracked = files.find((f) => f.id === "staged:tracked.ts")!
    expect(stagedTracked).toBeDefined()

    // Reject discarding staged file directly
    await expect(discardFile(repoDir, stagedTracked)).rejects.toThrow(
      "Unstage file before discarding",
    )

    await unstageFile(repoDir, "tracked.ts", true)
    files = await loadWorkingFiles(repoDir)
    expect(files.find((f) => f.id === "changes:tracked.ts")).toBeDefined()

    // Stage all & unstage all
    await stageAll(repoDir)
    files = await loadWorkingFiles(repoDir)
    expect(files.every((f) => f.section === "staged")).toBe(true)

    await unstageAll(repoDir, true)
    files = await loadWorkingFiles(repoDir)
    const changesTracked = files.find((f) => f.id === "changes:tracked.ts")!
    const untrackedTemp = files.find((f) => f.id === "untracked:temp.txt")!

    // Discard working edit & untracked file
    await discardFile(repoDir, changesTracked)
    await discardFile(repoDir, untrackedTemp)

    files = await loadWorkingFiles(repoDir)
    expect(files).toHaveLength(0)
    expect(await Bun.file(trackedPath).text()).toBe("const x = 1\n")
  })

  test("loadRefs and loadRefFiles support root and subsequent commits", async () => {
    const repoDir = await initTempRepo()
    writeFileSync(join(repoDir, "first.ts"), "export const first = true\n")
    await execGit(repoDir, ["add", "first.ts"], { readonly: false })
    await execGit(repoDir, ["commit", "-m", "first commit"], { readonly: false })

    writeFileSync(join(repoDir, "second.ts"), "export const second = true\n")
    await execGit(repoDir, ["add", "second.ts"], { readonly: false })
    await execGit(repoDir, ["commit", "-m", "second commit"], { readonly: false })

    const refs = await loadRefs(repoDir)
    const commitRefs = refs.filter((r) => r.kind === "commit")
    expect(commitRefs.length).toBe(2)

    // Latest commit diff
    const latest = commitRefs[0]!
    const latestFiles = await loadRefFiles(repoDir, {
      mode: "ref",
      ref: latest.ref,
      range: latest.range,
      label: latest.label,
      kind: "commit",
    })
    expect(latestFiles.map((f) => f.path)).toEqual(["second.ts"])

    // Root commit fallback diff
    const rootCommit = commitRefs[1]!
    const rootFiles = await loadRefFiles(repoDir, {
      mode: "ref",
      ref: rootCommit.ref,
      range: rootCommit.range,
      label: rootCommit.label,
      kind: "commit",
    })
    expect(rootFiles.map((f) => f.path)).toEqual(["first.ts"])
  })

  test("stageChunk, unstageChunk, and revertChunk apply single chunks independently", async () => {
    const repoDir = await initTempRepo()
    const multiPath = join(repoDir, "multi.ts")
    const baseLines = Array.from({ length: 16 }, (_, idx) => `line ${idx + 1}`)
    writeFileSync(multiPath, `${baseLines.join("\n")}\n`)
    await execGit(repoDir, ["add", "multi.ts"], { readonly: false })
    await execGit(repoDir, ["commit", "-m", "base"], { readonly: false })

    const edited = [...baseLines]
    edited[1] = "line 2 edited"
    edited[13] = "line 14 edited"
    writeFileSync(multiPath, `${edited.join("\n")}\n`)

    let files = await loadWorkingFiles(repoDir)
    const changesEntry = files.find((f) => f.id === "changes:multi.ts")!
    const changesPatch = await loadFilePatch(repoDir, changesEntry, { mode: "working" })
    const chunks = computeDiffChunks(changesPatch.patch, "unified")
    expect(chunks).toHaveLength(2)

    // Stage only chunk 0 -> both staged and changes entries exist
    await stageChunk(repoDir, changesEntry, chunks[0]!.patch)
    files = await loadWorkingFiles(repoDir)
    const stagedEntry = files.find((f) => f.id === "staged:multi.ts")!
    const remainingChanges = files.find((f) => f.id === "changes:multi.ts")!
    expect(stagedEntry).toBeDefined()
    expect(remainingChanges).toBeDefined()

    const stagedPatch = await loadFilePatch(repoDir, stagedEntry, { mode: "working" })
    expect(computeDiffChunks(stagedPatch.patch, "unified")).toHaveLength(1)
    expect(stagedPatch.patch).toContain("+line 2 edited")
    expect(stagedPatch.patch).not.toContain("+line 14 edited")

    // Unstage chunk 0 -> staged entry disappears, both chunks back in changes
    const stagedChunks = computeDiffChunks(stagedPatch.patch, "unified")
    await unstageChunk(repoDir, stagedEntry, stagedChunks[0]!.patch, true)
    files = await loadWorkingFiles(repoDir)
    expect(files.find((f) => f.id === "staged:multi.ts")).toBeUndefined()

    const reloadedChanges = files.find((f) => f.id === "changes:multi.ts")!
    const reloadedPatch = await loadFilePatch(repoDir, reloadedChanges, { mode: "working" })
    const reloadedChunks = computeDiffChunks(reloadedPatch.patch, "unified")
    expect(reloadedChunks).toHaveLength(2)

    // Revert only chunk 1 -> line 14 restored, line 2 edit stays
    await revertChunk(repoDir, reloadedChanges, reloadedChunks[1]!.patch)
    const finalContent = await Bun.file(multiPath).text()
    expect(finalContent).toContain("line 2 edited")
    expect(finalContent).toContain("line 14\n")
    expect(finalContent).not.toContain("line 14 edited")
  })

  test("shouldHandleWatchEvent ignores noisy git internals and node_modules", () => {
    expect(shouldHandleWatchEvent("src/App.tsx")).toBe(true)
    expect(shouldHandleWatchEvent(".git/index")).toBe(true)
    expect(shouldHandleWatchEvent(".git/HEAD")).toBe(true)
    expect(shouldHandleWatchEvent(".git/refs/heads/main")).toBe(true)
    expect(shouldHandleWatchEvent(".git/modules/sub-a/index")).toBe(true)
    expect(shouldHandleWatchEvent(".git/modules/sub-a/HEAD")).toBe(true)
    expect(shouldHandleWatchEvent(".git/modules/sub-a/index.lock")).toBe(false)
    expect(shouldHandleWatchEvent(".git/index.lock")).toBe(false)
    expect(shouldHandleWatchEvent(".git/objects/ab/cdef")).toBe(false)
    expect(shouldHandleWatchEvent("node_modules/pkg/index.js")).toBe(false)
    expect(shouldHandleWatchEvent("src/.DS_Store")).toBe(false)
    expect(shouldHandleWatchEvent(null)).toBe(true)
  })

  test("loadWorkspaceRepos discovers superproject and initialized submodules", async () => {
    const subSource = await initTempRepo()
    writeFileSync(join(subSource, "sub.ts"), "export const sub = 1\n")
    await execGit(subSource, ["add", "sub.ts"], { readonly: false })
    await execGit(subSource, ["commit", "-m", "init sub"], { readonly: false })

    const mainRepo = await initTempRepo()
    writeFileSync(join(mainRepo, "main.ts"), "export const main = 1\n")
    await execGit(mainRepo, ["add", "main.ts"], { readonly: false })
    await execGit(mainRepo, ["commit", "-m", "init main"], { readonly: false })
    await execGit(
      mainRepo,
      ["-c", "protocol.file.allow=always", "submodule", "add", subSource, "packages/sub-a"],
      { readonly: false },
    )
    await execGit(mainRepo, ["commit", "-m", "add submodule"], { readonly: false })

    // Modify file inside submodule
    writeFileSync(join(mainRepo, "packages/sub-a", "sub.ts"), "export const sub = 2\n")

    const repos = await loadWorkspaceRepos(mainRepo)
    expect(repos).toHaveLength(2)
    expect(repos[0]!.kind).toBe("root")
    expect(repos[1]!.kind).toBe("submodule")
    expect(repos[1]!.label).toBe("packages/sub-a")
    expect(repos[1]!.changedCount).toBe(1)
  })

  test("loadFilePatch populates imageDiff for modified, staged, untracked, and ref PNGs", async () => {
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
      // zlib wrapper: CMF=0x78, FLG=0x9c + raw deflate + adler32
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

    const repoDir = await initTempRepo()
    const imgPath = join(repoDir, "logo.png")
    writeFileSync(imgPath, makePng(2, 2, [255, 0, 0]))
    await execGit(repoDir, ["add", "logo.png"], { readonly: false })
    await execGit(repoDir, ["commit", "-m", "initial image"], { readonly: false })

    // Staged edit + unstaged edit + untracked image
    writeFileSync(imgPath, makePng(4, 3, [0, 255, 0]))
    await stageFile(repoDir, "logo.png")
    writeFileSync(imgPath, makePng(6, 5, [0, 0, 255]))
    writeFileSync(join(repoDir, "extra.png"), makePng(3, 2, [255, 255, 0]))

    const files = await loadWorkingFiles(repoDir)
    const staged = files.find((f) => f.id === "staged:logo.png")!
    const changes = files.find((f) => f.id === "changes:logo.png")!
    const untracked = files.find((f) => f.id === "untracked:extra.png")!
    expect(untracked.binary).toBe(true)

    const stagedPatch = await loadFilePatch(repoDir, staged, { mode: "working" })
    expect(stagedPatch.imageDiff?.before?.info).toMatchObject({ width: 2, height: 2, format: "png" })
    expect(stagedPatch.imageDiff?.after?.info).toMatchObject({ width: 4, height: 3, format: "png" })

    const changesPatch = await loadFilePatch(repoDir, changes, { mode: "working" })
    expect(changesPatch.imageDiff?.before?.info).toMatchObject({ width: 4, height: 3, format: "png" })
    expect(changesPatch.imageDiff?.after?.info).toMatchObject({ width: 6, height: 5, format: "png" })

    const untrackedPatch = await loadFilePatch(repoDir, untracked, { mode: "working" })
    expect(untrackedPatch.imageDiff?.before).toBeUndefined()
    expect(untrackedPatch.imageDiff?.after?.info).toMatchObject({ width: 3, height: 2, format: "png" })

    // Commit staged edit and verify ref diff
    await execGit(repoDir, ["commit", "-m", "update image"], { readonly: false })
    const refs = await loadRefs(repoDir)
    const headCommit = refs.find((r) => r.kind === "commit")!
    const refFiles = await loadRefFiles(repoDir, {
      mode: "ref",
      ref: headCommit.ref,
      range: headCommit.range,
      label: headCommit.label,
      kind: "commit",
    })
    const refImg = refFiles.find((f) => f.path === "logo.png")!
    const refPatch = await loadFilePatch(repoDir, refImg, {
      mode: "ref",
      ref: headCommit.ref,
      range: headCommit.range,
      label: headCommit.label,
      kind: "commit",
    })
    expect(refPatch.imageDiff?.before?.info).toMatchObject({ width: 2, height: 2, format: "png" })
    expect(refPatch.imageDiff?.after?.info).toMatchObject({ width: 4, height: 3, format: "png" })
  })
})
