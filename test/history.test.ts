import { afterEach, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { checkoutCommit, cherryPickCommit, loadCommitGraph, loadCommitMessage } from "../src/git/history"
import { loadRefFiles } from "../src/git/status"
import { execGit } from "../src/git/exec"

const tempDirs: string[] = []

async function initTempRepo(): Promise<string> {
  const root = mkdtempSync(join(tmpdir(), "gitty-history-test-"))
  tempDirs.push(root)
  await execGit(root, ["init", "-b", "main"], { readonly: false })
  await execGit(root, ["config", "user.email", "test@example.com"], { readonly: false })
  await execGit(root, ["config", "user.name", "Gitty History Test"], { readonly: false })
  return root
}

async function commit(root: string, message: string): Promise<string> {
  await execGit(root, ["add", "-A"], { readonly: false })
  await execGit(root, ["commit", "-m", message], { readonly: false })
  return (await execGit(root, ["rev-parse", "HEAD"])).stdout.trim()
}

afterEach(() => {
  while (tempDirs.length > 0) rmSync(tempDirs.pop()!, { recursive: true, force: true })
})

test("loads all-ref topology, parent SHAs, graph lanes, decorations, and full commit messages", async () => {
  const root = await initTempRepo()
  writeFileSync(join(root, "base.txt"), "base\n")
  const baseSha = await commit(root, "base")

  await execGit(root, ["checkout", "-b", "feature"], { readonly: false })
  writeFileSync(join(root, "feature.txt"), "feature\n")
  await execGit(root, ["add", "-A"], { readonly: false })
  await execGit(root, ["commit", "-m", "feature subject", "-m", "Feature body.", "-m", "Reviewed-by: Test <test@example.com>"], { readonly: false })
  const featureSha = (await execGit(root, ["rev-parse", "HEAD"])).stdout.trim()

  await execGit(root, ["checkout", "main"], { readonly: false })
  writeFileSync(join(root, "main.txt"), "main\n")
  const mainSha = await commit(root, "main")
  const page = await loadCommitGraph(root, 0)
  const bySha = new Map(page.commits.map((item) => [item.sha, item]))

  expect(bySha.size).toBe(3)
  expect(bySha.get(mainSha)?.parents).toEqual([baseSha])
  expect(bySha.get(featureSha)?.parents).toEqual([baseSha])
  expect(bySha.get(baseSha)?.parents).toEqual([])
  expect(bySha.get(mainSha)?.decorations).toContain("HEAD -> main")
  expect(bySha.get(featureSha)?.decorations).toContain("feature")
  expect(page.commits.every((item) => /[●◉]/.test(item.graph))).toBe(true)
  expect(page.commits.every((item) => item.graphColors.length === item.graph.length)).toBe(true)
  for (const [index, item] of page.commits.entries()) {
    for (const parent of item.parents) {
      expect(page.commits.findIndex((candidate) => candidate.sha === parent)).toBeGreaterThan(index)
    }
  }
  expect(await loadCommitMessage(root, featureSha)).toBe(
    "feature subject\n\nFeature body.\n\nReviewed-by: Test <test@example.com>",
  )
})

test("returns empty history and pages 101 commits with accurate hasMore", async () => {
  const emptyRoot = await initTempRepo()
  expect(await loadCommitGraph(emptyRoot, 0)).toEqual({ commits: [], hasMore: false })

  const root = await initTempRepo()
  const stream = Array.from({ length: 101 }, (_, index) => {
    const mark = index + 1
    const parent = index === 0 ? "" : `from :${mark - 1}\n`
    const message = `commit ${index}`
    return `commit refs/heads/main\nmark :${mark}\nauthor Gitty History Test <test@example.com> 1700000000 +0000\ncommitter Gitty History Test <test@example.com> 1700000000 +0000\ndata ${message.length}\n${message}\n${parent}\n`
  }).join("") + "done\n"
  await execGit(root, ["fast-import"], { readonly: false, stdin: stream })

  const first = await loadCommitGraph(root, 0)
  const second = await loadCommitGraph(root, 100)
  expect(first.commits).toHaveLength(100)
  expect(first.commits[99].parents).toEqual([second.commits[0].sha])
  expect(second.commits[0].parents).toEqual([])
  expect(second.commits).toHaveLength(1)
  expect(second.hasMore).toBe(false)
})

test("checks out detached commits and cherry-picks commits", async () => {
  const root = await initTempRepo()
  writeFileSync(join(root, "base.txt"), "base\n")
  const baseSha = await commit(root, "base")
  await execGit(root, ["checkout", "-b", "feature"], { readonly: false })
  writeFileSync(join(root, "feature.txt"), "feature\n")
  const featureSha = await commit(root, "feature commit")
  await execGit(root, ["checkout", "main"], { readonly: false })
  await cherryPickCommit(root, featureSha)
  expect((await execGit(root, ["rev-parse", "HEAD"])).stdout.trim()).toBe(featureSha)
  expect((await execGit(root, ["rev-parse", "HEAD^"])).stdout.trim()).toBe(baseSha)
  expect((await execGit(root, ["show", "HEAD:feature.txt"])).stdout).toBe("feature\n")
  expect((await execGit(root, ["log", "-1", "--format=%s"])).stdout.trim()).toBe("feature commit")

  await checkoutCommit(root, baseSha)
  expect((await execGit(root, ["rev-parse", "HEAD"])).stdout.trim()).toBe(baseSha)
  const symbolicHead = await execGit(root, ["symbolic-ref", "-q", "HEAD"], { allowExitCodes: [0, 1] })
  expect(symbolicHead.exitCode).toBe(1)
})


test("propagates cherry-pick conflicts and leaves Git sequencer state intact", async () => {
  const root = await initTempRepo()
  writeFileSync(join(root, "shared.txt"), "base\n")
  await commit(root, "base")

  await execGit(root, ["checkout", "-b", "feature"], { readonly: false })
  writeFileSync(join(root, "shared.txt"), "feature\n")
  const featureSha = await commit(root, "feature change")

  await execGit(root, ["checkout", "main"], { readonly: false })
  writeFileSync(join(root, "shared.txt"), "main\n")
  await commit(root, "main change")

  await expect(cherryPickCommit(root, featureSha)).rejects.toThrow("could not apply")
  expect((await execGit(root, ["status", "--porcelain"])).stdout).toContain("UU shared.txt")
})
test("rejects malformed SHAs before Git operations mutate repository", async () => {
  const root = await initTempRepo()
  writeFileSync(join(root, "base.txt"), "base\n")
  const headSha = await commit(root, "base")

  await expect(loadCommitMessage(root, "HEAD")).rejects.toThrow("Invalid commit SHA")
  await expect(checkoutCommit(root, "../HEAD")).rejects.toThrow("Invalid commit SHA")
  await expect(cherryPickCommit(root, "0".repeat(39))).rejects.toThrow("Invalid commit SHA")
  const missingSha = "f".repeat(40)
  await expect(loadCommitMessage(root, missingSha)).rejects.toThrow("bad object")
  await expect(checkoutCommit(root, missingSha)).rejects.toThrow("unable to read tree")
  expect((await execGit(root, ["rev-parse", "HEAD"])).stdout.trim()).toBe(headSha)
})

test("draws a merge with one color per branch and still lists the parentless first commit", async () => {
  const root = await initTempRepo()
  writeFileSync(join(root, "base.txt"), "base\n")
  const baseSha = await commit(root, "base")
  await execGit(root, ["checkout", "-b", "feature"], { readonly: false })
  writeFileSync(join(root, "feature.txt"), "feature\n")
  await commit(root, "feature")
  await execGit(root, ["checkout", "main"], { readonly: false })
  writeFileSync(join(root, "main.txt"), "main\n")
  await commit(root, "main")
  await execGit(root, ["merge", "--no-ff", "feature", "-m", "merge"], { readonly: false })

  const { commits } = await loadCommitGraph(root, 0)
  // Merge commit first (a ring), opening a second lane; then the commits of each branch; then the base.
  const [merge, ...rest] = commits
  expect(merge!.graph).toMatch(/^◉─╮/)
  expect(rest.map((item) => item.subject).sort()).toEqual(["base", "feature", "main"])
  const lane = (subject: string) => {
    const item = commits.find((candidate) => candidate.subject === subject)!
    return item.graphColors[[...item.graph].findIndex((char) => char === "●")]
  }
  // The main line and the feature branch each keep their own color; the base commit rejoins the main line.
  expect(lane("main")).toBe(merge!.graphColors[0])
  expect(lane("feature")).not.toBe(lane("main"))
  expect(lane("base")).toBe(lane("main"))

  const files = await loadRefFiles(root, {
    mode: "ref", ref: baseSha, range: `${baseSha}~1..${baseSha}`, label: "base", kind: "commit",
  })
  expect(files.map((file) => [file.path, file.status])).toEqual([["base.txt", "A"]])
})
