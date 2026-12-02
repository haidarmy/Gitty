import { destroyTreeSitterClient } from "@opentui/core"
import { testRender } from "@opentui/react/test-utils"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { execGit, resolveRepo } from "../src/git/exec"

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
