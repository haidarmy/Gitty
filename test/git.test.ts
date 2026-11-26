import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
  NotAGitRepoError,
  discardFile,
  execGit,
  loadFilePatch,
  loadRefFiles,
  loadRefs,
  loadWorkingFiles,
  resolveRepo,
  stageAll,
  stageFile,
  unstageAll,
  unstageFile,
} from "../src/git"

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
})
