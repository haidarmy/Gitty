import { afterEach, describe, expect, test } from "bun:test"
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { discardFiles, stagePaths } from "../src/git/actions"
import { execGit } from "../src/git/exec"
import { loadStashes, stashSection } from "../src/git/stash"
import { loadWorkingFiles } from "../src/git/status"
import { fileRowActions, sectionRowActions } from "../src/tree/rowActions"
import { cleanupTestHarness, tempDirs } from "./helpers"

afterEach(cleanupTestHarness)

async function createRepo() {
  const dir = mkdtempSync(join(tmpdir(), "gitty-section-actions-"))
  tempDirs.push(dir)
  const run = (...args: string[]) => execGit(dir, args, { readonly: false })
  await run("init", "-b", "main")
  await run("config", "user.email", "test@example.com")
  await run("config", "user.name", "Gitty Section Test")
  writeFileSync(join(dir, "a.txt"), "a\n")
  writeFileSync(join(dir, "b.txt"), "b\n")
  await run("add", "a.txt", "b.txt")
  await run("commit", "-m", "initial")
  // a.txt staged, b.txt changed, new.txt untracked.
  writeFileSync(join(dir, "a.txt"), "a staged\n")
  await run("add", "a.txt")
  writeFileSync(join(dir, "b.txt"), "b changed\n")
  writeFileSync(join(dir, "new.txt"), "new\n")
  return dir
}

const sections = async (dir: string) =>
  Object.fromEntries((await loadWorkingFiles(dir)).map((f) => [f.path, f.section]))

describe("section actions", () => {
  test("stagePaths stages only the given paths", async () => {
    const dir = await createRepo()
    await stagePaths(dir, ["new.txt"])
    expect(await sections(dir)).toEqual({ "a.txt": "staged", "b.txt": "changes", "new.txt": "staged" })
  })

  test("discardFiles restores tracked files and deletes untracked ones", async () => {
    const dir = await createRepo()
    const files = await loadWorkingFiles(dir)
    await discardFiles(dir, files.filter((f) => f.section !== "staged"))
    expect(readFileSync(join(dir, "b.txt"), "utf8")).toBe("b\n")
    expect(existsSync(join(dir, "new.txt"))).toBe(false)
    expect(await sections(dir)).toEqual({ "a.txt": "staged" })
  })

  test("stashSection stashes one section and leaves the others", async () => {
    const dir = await createRepo()
    await stashSection(dir, "staged", [])
    expect(await sections(dir)).toEqual({ "b.txt": "changes", "new.txt": "untracked" })

    await stashSection(dir, "untracked", ["new.txt"])
    expect(await sections(dir)).toEqual({ "b.txt": "changes" })

    await stashSection(dir, "changes", ["b.txt"])
    expect(await sections(dir)).toEqual({})
    expect(await loadStashes(dir)).toHaveLength(3)
  })

  test("row actions per section", () => {
    const ids = (actions: readonly { id: string }[]) => actions.map((a) => a.id)
    expect(ids(fileRowActions({ section: "changes" }))).toEqual(["discard", "stage"])
    expect(ids(fileRowActions({ section: "untracked" }))).toEqual(["discard", "stage"])
    expect(ids(fileRowActions({ section: "staged" }))).toEqual(["unstage"])
    expect(ids(fileRowActions({ section: "conflicts" }))).toEqual(["stage"])
    expect(ids(sectionRowActions("changes"))).toEqual(["stash", "discard", "stage"])
    expect(ids(sectionRowActions("staged"))).toEqual(["stash", "unstage"])
    expect(ids(sectionRowActions("conflicts"))).toEqual([])
  })
})
