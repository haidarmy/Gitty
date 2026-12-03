import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { loadBranches, switchBranch } from "../src/git/branches"
import { execGit } from "../src/git/exec"
import { filterBranches } from "../src/tree/branches"
import { cleanupTestHarness, tempDirs } from "./helpers"

afterEach(cleanupTestHarness)

async function git(cwd: string, ...args: string[]) {
  await execGit(cwd, args, { readonly: false })
}

async function createBranchRepo() {
  const dir = mkdtempSync(join(tmpdir(), "gitty-branches-"))
  tempDirs.push(dir)
  await git(dir, "init", "-b", "main")
  await git(dir, "config", "user.email", "test@example.com")
  await git(dir, "config", "user.name", "Gitty Branch Test")
  writeFileSync(join(dir, "a.txt"), "one\n")
  await git(dir, "add", "a.txt")
  await git(dir, "commit", "-m", "initial")
  await git(dir, "branch", "feature/x")
  return dir
}

describe("branches", () => {
  test("loadBranches lists the current branch first and marks it", async () => {
    const dir = await createBranchRepo()
    const branches = await loadBranches(dir)
    expect(branches.map((b) => b.name)).toEqual(["main", "feature/x"])
    expect(branches[0]?.current).toBe(true)
    expect(branches[1]?.current).toBe(false)
  })

  test("loadBranches hides a remote branch that has a local twin and keeps the others", async () => {
    const dir = await createBranchRepo()
    const sha = (await execGit(dir, ["rev-parse", "HEAD"])).stdout.trim()
    await git(dir, "update-ref", "refs/remotes/origin/main", sha)
    await git(dir, "update-ref", "refs/remotes/origin/only-remote", sha)
    const branches = await loadBranches(dir)
    expect(branches.map((b) => b.name)).toEqual(["main", "feature/x", "origin/only-remote"])
    expect(branches[2]?.remote).toBe(true)
  })

  test("switchBranch checks out a local branch and tracks a remote-only one", async () => {
    const dir = await createBranchRepo()
    await switchBranch(dir, "feature/x", false)
    expect((await execGit(dir, ["branch", "--show-current"])).stdout.trim()).toBe("feature/x")

    const sha = (await execGit(dir, ["rev-parse", "HEAD"])).stdout.trim()
    await git(dir, "remote", "add", "origin", dir)
    await git(dir, "update-ref", "refs/remotes/origin/only-remote", sha)
    await switchBranch(dir, "origin/only-remote", true)
    expect((await execGit(dir, ["branch", "--show-current"])).stdout.trim()).toBe("only-remote")
  })

  test("switchBranch refuses option-like or malformed names", async () => {
    const dir = await createBranchRepo()
    await expect(switchBranch(dir, "--orphan", false)).rejects.toThrow("Invalid branch name")
    await expect(switchBranch(dir, "bad..name", false)).rejects.toThrow("Invalid branch name")
    await expect(switchBranch(dir, "nosuchbranch", true)).rejects.toThrow("Invalid branch name")
  })

  test("switchBranch surfaces git's error when local changes would be overwritten", async () => {
    const dir = await createBranchRepo()
    await git(dir, "checkout", "feature/x")
    writeFileSync(join(dir, "a.txt"), "feature\n")
    await git(dir, "commit", "-am", "feature change")
    await git(dir, "checkout", "main")
    writeFileSync(join(dir, "a.txt"), "dirty\n")
    await expect(switchBranch(dir, "feature/x", false)).rejects.toThrow(/overwritten|local changes/i)
    expect((await execGit(dir, ["branch", "--show-current"])).stdout.trim()).toBe("main")
  })

  test("filterBranches matches name and detail, case-insensitively", () => {
    const items = [
      { name: "main", remote: false, current: true, detail: "abc1234 initial" },
      { name: "feature/Login", remote: false, current: false, detail: "def5678 add form" },
    ]
    expect(filterBranches(items, "login").map((b) => b.name)).toEqual(["feature/Login"])
    expect(filterBranches(items, "INITIAL").map((b) => b.name)).toEqual(["main"])
    expect(filterBranches(items, "  ").length).toBe(2)
  })
})
