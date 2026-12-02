import { destroyTreeSitterClient, RGBA } from "@opentui/core"
import { testRender } from "@opentui/react/test-utils"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { execGit, resolveRepo } from "../src/git/exec"
import { getTheme } from "../src/theme"

export const tempDirs: string[] = []

export async function createSampleRepo() {
  const dir = mkdtempSync(join(tmpdir(), "gitty-ui-test-"))
  tempDirs.push(dir)
  await execGit(dir, ["init", "-b", "main"], { readonly: false })
  await execGit(dir, ["config", "user.email", "test@example.com"], { readonly: false })
  await execGit(dir, ["config", "user.name", "Gitty UI Test"], { readonly: false })

  writeFileSync(join(dir, "alpha.ts"), "export const alpha = 1\n")
  writeFileSync(join(dir, "beta.ts"), "export const beta = 'old'\n")
  await execGit(dir, ["add", "."], { readonly: false })
  await execGit(dir, ["commit", "-m", "initial"], { readonly: false })

  // Staged modification
  writeFileSync(join(dir, "alpha.ts"), "export const alpha = 2\n")
  await execGit(dir, ["add", "alpha.ts"], { readonly: false })

  // Unstaged modification
  writeFileSync(join(dir, "beta.ts"), "export const beta = 'new'\n")

  // Untracked file
  writeFileSync(join(dir, "gamma.ts"), "export const gamma = true\n")

  return resolveRepo(dir)
}

export async function waitForUi(
  setup: Awaited<ReturnType<typeof testRender>>,
  predicate: (frame: string) => boolean,
  timeoutMs = 3000,
): Promise<string> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    await setup.renderOnce()
    const frame = setup.captureCharFrame()
    if (predicate(frame)) return frame
    await Bun.sleep(15)
  }
  await setup.renderOnce()
  const lastFrame = setup.captureCharFrame()
  throw new Error(`Timed out waiting for UI condition.\nLast frame:\n${lastFrame}`)
}

export async function cleanupTestHarness() {
  await destroyTreeSitterClient()
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    rmSync(dir, { recursive: true, force: true })
  }
}

/** Writes a user config file and points Gitty at it; layouts are read once at mount. */
export function useTestConfig(config: Record<string, unknown>): void {
  const dir = mkdtempSync(join(tmpdir(), "gitty-test-config-"))
  tempDirs.push(dir)
  const path = join(dir, "config.json")
  writeFileSync(path, JSON.stringify(config))
  process.env.GITTY_CONFIG_PATH = path
}

/** The bottom bar's text. */
export function footerLine(frame: string): string {
  return frame.trimEnd().split("\n").at(-1) ?? ""
}

/** True when the bottom bar shows this state (merging main, a stash or commit label; the working tree shows none). */
export function hasState(frame: string, state: string): boolean {
  return `  ${footerLine(frame).trim()}  `.includes(`  ${state}  `)
}

const SECTION_NAMES: Record<string, string> = {
  Staged: "staged", Changes: "working", Untracked: "untracked", "Merge changes": "conflict", "Files in": "changed",
}

/** The section of the selected sidebar file: staged, working, untracked, conflict, or changed (comparison or stash). */
export function activeSection(frame: string): string | undefined {
  const lines = frame.split("\n").map((line) => line.slice(0, 40))
  const row = lines.findIndex((line) => /^▌ (?!Commit)\S/.test(line))
  for (let i = row; i >= 0; i--) {
    const title = /^[▾▸] (Staged|Changes|Untracked|Merge changes|Files in)\b/.exec(lines[i]!)
    if (title) return SECTION_NAMES[title[1]!]
  }
  return undefined
}

/** True when the selected file is in this section; "stash" means the toolbar names a stash. */
export function inSection(frame: string, section: string): boolean {
  // The toolbar names the stash; the bottom bar may only be showing a message about one.
  if (section === "stash") return frame.split("\n").slice(0, 5).some((row) => row.includes("stash@{"))
  return activeSection(frame) === section
}

/** True in the normal working-tree mode: the selected file is in a working-tree section. */
export function inWorkingMode(frame: string): boolean {
  const section = activeSection(frame)
  return section !== undefined && section !== "changed"
}

/** Diff lines show a line number and a sign; a split view has two of them side by side. */
export function hasView(frame: string, view: string): boolean {
  const rows = frame.split("\n")
  if (view === "inline" || view === "3-way") return rows.slice(0, 5).some((row) => row.trimEnd().endsWith(`  ${view}`))
  const signs = rows.slice(3).map((row) => (row.slice(40).match(/\b\d+ [-+] \S/g) ?? []).length)
  return view === "split" ? signs.some((n) => n >= 2) : signs.some((n) => n === 1) && !signs.some((n) => n >= 2)
}

/** Width of the sidebar, read from the background change on the top row. */
export function sidebarWidth(setup: Awaited<ReturnType<typeof testRender>>): number {
  return setup.captureSpans().lines[0]?.spans[0]?.width ?? 0
}

/** Screen row of the first sidebar line containing this text. */
export function sidebarRow(frame: string, text: string, width = 30): number {
  const row = frame.split("\n").findIndex((line) => line.slice(0, width).includes(text))
  if (row === -1) throw new Error(`No sidebar row with ${text}\n${frame}`)
  return row
}

/** True when the sidebar's top-left cell has this theme's panel color. */
export function panelMatches(setup: Awaited<ReturnType<typeof testRender>>, name: string, mode: "dark" | "light" = "dark"): boolean {
  const bg = setup.captureSpans().lines[0]?.spans[0]?.bg
  return bg?.equals(RGBA.fromHex(getTheme(name, mode).backgroundPanel)) === true
}

/** True when this word on this screen row is drawn in the theme's primary color, which marks the focused pane. */
export function isHighlighted(setup: Awaited<ReturnType<typeof testRender>>, row: number, word: string): boolean {
  const primary = RGBA.fromHex(getTheme("opencode", "dark").primary)
  const spans = setup.captureSpans().lines[row]?.spans ?? []
  return spans.some((span) => span.text.trim() === word && span.fg.equals(primary))
}

/** The bottom bar while the pointer is on the hash next to "Files in"; the pointer moves away after. */
export async function footerOnSourceHash(setup: Awaited<ReturnType<typeof testRender>>): Promise<string> {
  const lines = setup.captureCharFrame().split("\n")
  const y = lines.findIndex((line) => /^▾ Files in /.test(line))
  if (y < 0) return ""
  await setup.mockMouse.moveTo(lines[y]!.indexOf("Files in") + 10, y)
  for (let i = 0; i < 6; i++) {
    await Bun.sleep(30)
    await setup.renderOnce()
  }
  const footer = footerLine(setup.captureCharFrame())
  await setup.mockMouse.moveTo(setup.captureCharFrame().split("\n")[0]!.length - 2, 0)
  await setup.renderOnce()
  return footer
}
