import type { TestRendererSetup } from "@opentui/core/testing"
import { MouseButtons } from "@opentui/core/testing"
import { testRender } from "@opentui/react/test-utils"
import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { App } from "../src/App"
import { execGit, resolveRepo } from "../src/git/exec"
import { cleanupTestHarness, footerOnSourceHash, inWorkingMode, isHighlighted, tempDirs, waitForUi } from "./helpers"

afterEach(async () => {
  delete process.env.GITTY_CONFIG_PATH
  await cleanupTestHarness()
})

const menuLabels = [
  "Checkout (detached)",
  "Cherry pick",
  "Compare with working tree",
  "Copy commit hash",
  "Copy commit message",
]

async function createHistoryRepo() {
  const root = mkdtempSync(join(tmpdir(), "gitty-history-ui-"))
  tempDirs.push(root)
  await execGit(root, ["init", "-b", "main"], { readonly: false })
  await execGit(root, ["config", "user.email", "history-ui@example.com"], { readonly: false })
  await execGit(root, ["config", "user.name", "Gitty History UI"], { readonly: false })

  writeFileSync(join(root, "tracked.txt"), 'export const value = "base-value"\n')
  await execGit(root, ["add", "tracked.txt"], { readonly: false })
  await execGit(root, [
    "commit", "-m", "Graph base commit", "-m", "Full commit body.", "-m", "Reviewed-by: UI Test",
  ], { readonly: false })
  const baseSha = (await execGit(root, ["rev-parse", "HEAD"])).stdout.trim()
  await execGit(root, ["tag", "graph-base", baseSha], { readonly: false })

  await execGit(root, ["checkout", "-b", "feature"], { readonly: false })
  writeFileSync(join(root, "feature.txt"), "feature-payload\n")
  await execGit(root, ["add", "feature.txt"], { readonly: false })
  await execGit(root, ["commit", "-m", "Feature payload"], { readonly: false })
  const featureSha = (await execGit(root, ["rev-parse", "HEAD"])).stdout.trim()

  await execGit(root, ["checkout", "main"], { readonly: false })
  writeFileSync(join(root, "tracked.txt"), 'export const value = "working-value"\n')
  await execGit(root, ["commit", "-am", "Working tree target"], { readonly: false })
  return { root, repo: await resolveRepo(root), baseSha, featureSha }
}

let configPath = ""
const layouts = ["sidebar", "modal"] as const

/** Layout is read once at mount, so the config must be in place before rendering. */
function useLayout(layout: (typeof layouts)[number]) {
  const dir = mkdtempSync(join(tmpdir(), "gitty-graph-config-"))
  tempDirs.push(dir)
  configPath = join(dir, "config.json")
  writeFileSync(configPath, JSON.stringify({ commitGraphLayout: layout }))
  process.env.GITTY_CONFIG_PATH = configPath
}

async function openGraph(setup: TestRendererSetup, subject: string) {
  setup.mockInput.pressKey("g", { ctrl: true })
  // Opened and finished loading (a short sidebar clips long subjects, so wait on state, not on text).
  return waitForUi(setup, (frame) =>
    /Commit Graph|▾ Graph/.test(frame) && !frame.includes("oading") && frame.includes(subject.slice(0, 7)))
}

async function rightClickCommit(setup: TestRendererSetup, subject: string) {
  const frame = await waitForUi(setup, (value) => value.includes(subject))
  const lines = frame.split("\n")
  const y = lines.findIndex((line, index) => index > 0 && line.includes(subject))
  await setup.mockMouse.click(lines[y]!.indexOf(subject), y, MouseButtons.RIGHT)
  const menu = await waitForUi(setup, (value) => menuLabels.every((label) => value.includes(label)))
  for (const label of menuLabels) expect(menu).toContain(label)
  return menu
}

async function waitForCopyToast(setup: TestRendererSetup) {
  const toast = await waitForUi(setup, (frame) =>
    frame.includes("Copied commit hash") ||
    frame.includes("Copied commit message") ||
    frame.includes("Clipboard copy unavailable"),
  )
  return toast
}


async function testCommitCopy(layout: (typeof layouts)[number], action: "h" | "m", successToast: string) {
  useLayout(layout)
  const { repo } = await createHistoryRepo()
  const setup: TestRendererSetup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 32 })
  try {
    await openGraph(setup, "Graph base commit")
    await rightClickCommit(setup, "Graph base commit")
    setup.mockInput.pressKey(action)
    const toast = await waitForCopyToast(setup)
    expect(toast.includes(successToast) || toast.includes("Clipboard copy unavailable")).toBe(true)
  } finally {
    await setup.dispose()
  }
}

const head = async (root: string) => (await execGit(root, ["rev-parse", "HEAD"])).stdout.trim()

for (const layout of layouts) {
  describe(`Commit graph (${layout})`, () => {
    test("compares a commit with the working tree; q returns without exiting", async () => {
      useLayout(layout)
      const { repo, baseSha } = await createHistoryRepo()
      let exitCount = 0
      const setup: TestRendererSetup = await testRender(<App repo={repo} onExit={() => { exitCount++ }} />, { width: 140, height: 32 })
      try {
        const graph = await openGraph(setup, "Graph base commit")
        if (layout === "modal") expect(graph).toContain("graph-base")
        await rightClickCommit(setup, "Graph base commit")
        setup.mockInput.pressKey("w")
        const compared = await waitForUi(setup, (frame) =>
          frame.includes(`Files in ${baseSha.slice(0, 7)}`) && frame.includes("base-value") && frame.includes("working-value"))
        expect(compared).not.toContain("Commit Graph")
        expect(await footerOnSourceHash(setup)).toContain(`${baseSha.slice(0, 7)} ↔ working tree`)
        setup.mockInput.pressKey("q")
        const returned = await waitForUi(setup, (frame) => inWorkingMode(frame) && !frame.includes("Commit Graph"))
        expect(returned).toContain("Returned to working tree")
        expect(exitCount).toBe(0)
      } finally {
        await setup.dispose()
      }
    })

    test("checkout runs only after confirmation", async () => {
      useLayout(layout)
      const { root, repo, baseSha } = await createHistoryRepo()
      const before = await head(root)
      const setup: TestRendererSetup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 32 })
      try {
        await openGraph(setup, "Graph base commit")
        await rightClickCommit(setup, "Graph base commit")
        setup.mockInput.pressKey("d")
        await waitForUi(setup, (frame) => frame.includes("Check out this commit?"))
        setup.mockInput.pressKey("n")
        await waitForUi(setup, (frame) => !frame.includes("Check out this commit?"))
        expect(await head(root)).toBe(before)

        await rightClickCommit(setup, "Graph base commit")
        setup.mockInput.pressKey("d")
        await waitForUi(setup, (frame) => frame.includes("Check out this commit?"))
        setup.mockInput.pressKey("y")
        const frame = await waitForUi(setup, (value) => value.includes(`Checked out ${baseSha.slice(0, 7)}`))
        expect(frame).not.toContain("Commit Graph")
        expect(await head(root)).toBe(baseSha)
      } finally {
        await setup.dispose()
      }
    })

    test("cherry-picks after confirmation", async () => {
      useLayout(layout)
      const { root, repo, featureSha } = await createHistoryRepo()
      const setup: TestRendererSetup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 32 })
      try {
        await openGraph(setup, "Feature payload")
        await rightClickCommit(setup, "Feature payload")
        setup.mockInput.pressKey("p")
        await waitForUi(setup, (frame) => frame.includes("Cherry-pick this commit?"))
        setup.mockInput.pressEnter()
        await waitForUi(setup, (value) => value.includes(`Cherry-picked ${featureSha.slice(0, 7)}`))
        expect((await Bun.file(join(root, "feature.txt")).text()).trim()).toBe("feature-payload")
      } finally {
        await setup.dispose()
      }
    })

    test("search keeps letters out of the action keys and survives reopening", async () => {
      useLayout(layout)
      const { repo } = await createHistoryRepo()
      const setup: TestRendererSetup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 32 })
      try {
        await openGraph(setup, "Working tree target")
        setup.mockInput.pressKey("/")
        await setup.renderOnce()
        await setup.mockInput.typeText("payload")
        const onlyMatch = (frame: string) => frame.includes("Feature") && !frame.includes("Graph base")
        await waitForUi(setup, onlyMatch)
        expect(setup.captureCharFrame()).not.toContain("this commit?")
        setup.mockInput.pressEnter()
        await setup.renderOnce()
        setup.mockInput.pressKey("g", { ctrl: true })
        await waitForUi(setup, (frame) => !/Commit Graph|▾ Graph/.test(frame))
        setup.mockInput.pressKey("g", { ctrl: true })
        await waitForUi(setup, (frame) => /Commit Graph|▾ Graph/.test(frame) && onlyMatch(frame))
      } finally {
        await setup.dispose()
      }
    })

    test("copies the hash", () => testCommitCopy(layout, "h", "Copied commit hash"))
    test("copies the message", () => testCommitCopy(layout, "m", "Copied commit message"))
  })
}

test("graph section sits under the changes, opens commits on Enter, and follows new commits", async () => {
  useLayout("sidebar")
  const { root, repo } = await createHistoryRepo()
  writeFileSync(join(root, "untracked.txt"), "new\n")
  let exitCount = 0
  const setup: TestRendererSetup = await testRender(<App repo={repo} onExit={() => { exitCount++ }} />, { width: 140, height: 32 })
  try {
    await waitForUi(setup, (frame) => frame.includes("▸ Graph") && frame.includes("untracked.txt"))
    const open = await openGraph(setup, "Working tree target")
    expect(open.indexOf("untracked.txt")).toBeLessThan(open.indexOf("▾ Graph"))

    setup.mockInput.pressKey("/")
    await setup.renderOnce()
    await setup.mockInput.typeText("Feature payload")
    await waitForUi(setup, (frame) => !frame.includes("Graph ba"))
    setup.mockInput.pressEnter()
    await setup.renderOnce()
    expect(inWorkingMode(setup.captureCharFrame())).toBe(true)
    setup.mockInput.pressEnter()
    await waitForUi(setup, (frame) => frame.includes("feature-payload"))

    setup.mockInput.pressEscape()
    await waitForUi(setup, () => isHighlighted(setup, 1, "Files"))
    setup.mockInput.pressKey("d")
    await waitForUi(setup, (frame) => frame.includes("Discard only available"))
    setup.mockInput.pressKey("q")
    await waitForUi(setup, (frame) => inWorkingMode(frame) && frame.includes("▾ Graph") && frame.includes("untracked.txt"))
    expect(exitCount).toBe(0)

    await execGit(root, ["add", "untracked.txt"], { readonly: false })
    await execGit(root, ["commit", "-m", "Feature payload two"], { readonly: false })
    await waitForUi(setup, (frame) => frame.includes("Feature payload two"))
  } finally {
    await setup.dispose()
  }
})

test("graph section opens on a narrow terminal and shows the parentless first commit", async () => {
  useLayout("sidebar")
  const { repo } = await createHistoryRepo()
  const setup: TestRendererSetup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 70, height: 24 })
  try {
    await openGraph(setup, "Working tree target")
    await waitForUi(setup, (frame) => frame.includes("Graph b"))
    for (let i = 0; i < 4; i++) setup.mockInput.pressArrow("down")
    await setup.renderOnce()
    setup.mockInput.pressEnter()
    await waitForUi(setup, (frame) => frame.includes("base-value") && frame.includes("tracked.txt"))
  } finally {
    await setup.dispose()
  }
})

test("palette toggle switches an open graph to the modal and saves the choice", async () => {
  useLayout("sidebar")
  const { repo } = await createHistoryRepo()
  const setup: TestRendererSetup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 32 })
  try {
    await openGraph(setup, "Working tree target")
    setup.mockInput.pressKey("?")
    await waitForUi(setup, (frame) => frame.includes("Commands"))
    await setup.mockInput.typeText("settings")
    await waitForUi(setup, (frame) => frame.includes("Open settings"))
    setup.mockInput.pressEnter()
    await waitForUi(setup, (frame) => frame.includes("Commit graph (sidebar / modal)"))
    await setup.mockInput.typeText("commit graph")
    await waitForUi(setup, (frame) => !frame.includes("Stashes (sidebar"))
    setup.mockInput.pressEnter()
    const modal = await waitForUi(setup, (frame) => frame.includes("Commit Graph") && frame.includes("w compare"))
    expect(modal).not.toContain("▾ Graph")
    expect(await Bun.file(configPath).json()).toMatchObject({ commitGraphLayout: "modal" })
  } finally {
    await setup.dispose()
  }
})

/** 130 linear commits: one more page than the 100 the graph loads first. */
async function createLongHistoryRepo() {
  const root = mkdtempSync(join(tmpdir(), "gitty-history-long-"))
  tempDirs.push(root)
  await execGit(root, ["init", "-b", "main"], { readonly: false })
  const stream = Array.from({ length: 130 }, (_, index) => {
    const mark = index + 1
    const parent = index === 0 ? "" : `from :${mark - 1}\n`
    const message = `history item ${String(index).padStart(3, "0")}`
    return `commit refs/heads/main\nmark :${mark}\nauthor T <t@example.com> 1700000000 +0000\ncommitter T <t@example.com> 1700000000 +0000\ndata ${message.length}\n${message}\n${parent}\n`
  }).join("") + "done\n"
  await execGit(root, ["fast-import"], { readonly: false, stdin: stream })
  await execGit(root, ["reset", "--hard"], { readonly: false })
  return resolveRepo(root)
}

for (const layout of layouts) {
  test(`${layout}: scrolling to the end loads the next page by itself and keeps the scroll position`, async () => {
    useLayout(layout)
    const repo = await createLongHistoryRepo()
    const setup: TestRendererSetup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 40 })
    try {
      await openGraph(setup, "history item 129")
      expect(setup.captureCharFrame()).not.toContain("Load more")
      const frame0 = setup.captureCharFrame().split("\n")
      const row = frame0.findIndex((line) => line.includes("history item 129"))
      const x = frame0[row]!.indexOf("history item")
      // Page one holds items 129..030, so "02x" only appears once the next page has loaded by itself.
      const firstVisible = (value: string) => Number(/history item (\d+)/.exec(value)?.[1] ?? Number.NaN)
      let frame = ""
      let top = firstVisible(setup.captureCharFrame())
      const deadline = Date.now() + 20000
      while (!frame.includes("history item 02") && Date.now() < deadline) {
        await setup.mockMouse.scroll(x, row + 2, "down")
        await setup.renderOnce()
        await Bun.sleep(5)
        frame = setup.captureCharFrame()
        const now = firstVisible(frame)
        if (Number.isNaN(now)) continue // a frame caught between two renders
        // Scrolling down only ever moves to older commits; a jump back up is the list resetting.
        expect(now).toBeLessThanOrEqual(top)
        top = now
      }
      expect(frame).toContain("history item 02")
      for (let i = 0; i < 40; i++) {
        await setup.mockMouse.scroll(x, row + 2, "down")
        await setup.renderOnce()
        await Bun.sleep(5)
        const now = firstVisible(setup.captureCharFrame())
        if (Number.isNaN(now)) continue
        expect(now).toBeLessThanOrEqual(top)
        top = now
      }
    } finally {
      await setup.dispose()
    }
  }, 30000)
}

test("rows leave out the commit hash and show branch names as badges", async () => {
  useLayout("sidebar")
  const { repo, baseSha } = await createHistoryRepo()
  const setup: TestRendererSetup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 32 })
  try {
    const frame = await openGraph(setup, "Working tree target")
    expect(frame).not.toContain(baseSha.slice(0, 7))
    expect(frame).toMatch(/Working tree target\s+main/)
    expect(frame).not.toContain("HEAD ->")
  } finally {
    await setup.dispose()
  }
})

test("dragging the rule above the graph resizes the section", async () => {
  useLayout("sidebar")
  const { repo } = await createHistoryRepo()
  const setup: TestRendererSetup = await testRender(<App repo={repo} onExit={() => {}} />, { width: 140, height: 40 })
  try {
    const rowOf = (frame: string, text: string) => frame.split("\n").findIndex((line) => line.includes(text))
    const frame = await openGraph(setup, "Working tree target")
    const header = rowOf(frame, "▾ Graph")
    // Like the sidebar divider, the line shows a resize arrow only while the pointer is on it.
    expect(frame).not.toContain("⇕")
    await setup.mockMouse.moveTo(5, header - 1)
    await waitForUi(setup, (value) => value.split("\n")[header - 1]!.includes("⇕"))
    await setup.mockMouse.moveTo(60, 5)
    await waitForUi(setup, (value) => !value.includes("⇕"))
    await setup.mockMouse.drag(5, header - 1, 5, header - 4)
    const taller = await waitForUi(setup, (value) => rowOf(value, "▾ Graph") === header - 3)
    expect(taller).toContain("Working tree target")

    await setup.mockMouse.drag(5, header - 4, 5, header + 3)
    const shorter = await waitForUi(setup, (value) => rowOf(value, "▾ Graph") === header + 4)
    expect(shorter).toContain("▾ Graph")

    // Dragging far past either end keeps the file list and the graph usable.
    await setup.mockMouse.drag(5, header + 3, 5, 1)
    const clamped = await waitForUi(setup, (value) => rowOf(value, "▾ Graph") >= 0 && rowOf(value, "▾ Graph") < header - 3)
    expect(rowOf(clamped, "▾ Graph")).toBeGreaterThan(8)
  } finally {
    await setup.dispose()
  }
})
