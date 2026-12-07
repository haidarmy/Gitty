import { destroyTreeSitterClient, RGBA } from "@opentui/core"
import { testRender } from "@opentui/react/test-utils"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { execGit, resolveRepo } from "../src/git/exec"
import { getTheme } from "../src/theme"

// Frames are asserted as plain text; the host terminal's Nerd Font must not change them.
process.env.GITTY_ICONS = "0"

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

/** The floating toast's text, its wrapped lines joined by spaces; "" when none shows. */
export function toastText(frame: string): string {
  return frame
    .split("\n")
    .map((line) => {
      const start = line.indexOf("┃")
      const end = line.lastIndexOf("┃")
      return start === -1 || end === start ? "" : line.slice(start + 1, end).trim()
    })
    .filter((text) => text !== "")
    .join(" ")
}

/** Click the toast away so the text under it shows. */
export async function dismissToast(setup: Awaited<ReturnType<typeof testRender>>): Promise<void> {
  const lines = setup.captureCharFrame().split("\n")
  const row = lines.findIndex((line) => line.indexOf("┃") !== line.lastIndexOf("┃"))
  if (row === -1) return
  await setup.mockMouse.click(lines[row]!.indexOf("┃") + 2, row)
  await setup.renderOnce()
}

/** Wait for a toast with this text, then click it away. */
export async function takeToast(setup: Awaited<ReturnType<typeof testRender>>, text: string): Promise<void> {
  await waitForUi(setup, (frame) => toastText(frame).includes(text))
  await dismissToast(setup)
}

/** True when the bottom bar shows this state (merging main, a stash or commit label; the working tree shows none). */
export function hasState(frame: string, state: string): boolean {
  return `  ${footerLine(frame).trim()}  `.includes(`  ${state}  `)
}

const SECTION_NAMES: Record<string, string> = {
  Staged: "staged", Changes: "working", Untracked: "untracked", "Merge changes": "conflict",
}

/** The section of the selected sidebar file: staged, working, untracked or conflict. A viewed commit or stash selects none. */
export function activeSection(frame: string): string | undefined {
  const lines = frame.split("\n").map((line) => line.slice(0, 40))
  const row = lines.findIndex((line) => /^▌ (?!Commit|Nothing staged)\S/.test(line))
  for (let i = row; i >= 0; i--) {
    const title = /^[▾▸] (Staged|Changes|Untracked|Merge changes)\b/.exec(lines[i]!)
    if (title) return SECTION_NAMES[title[1]!]
  }
  return undefined
}

/** True when the selected file is in this section. */
export function inSection(frame: string, section: string): boolean {
  return activeSection(frame) === section
}

/** True in the normal working-tree mode: the selected file is in a working-tree section. */
export function inWorkingMode(frame: string): boolean {
  return activeSection(frame) !== undefined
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
