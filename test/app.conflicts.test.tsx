import { testRender } from "@opentui/react/test-utils"
import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, unlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { App } from "../src/App"
import { execGit, resolveRepo } from "../src/git/exec"
import { cleanupTestHarness, tempDirs, waitForUi } from "./helpers"

afterEach(cleanupTestHarness)

async function createMergeConflictRepo() {
  const dir = mkdtempSync(join(tmpdir(), "gitty-ui-conflict-"))
  tempDirs.push(dir)
  await execGit(dir, ["init", "-b", "main"], { readonly: false })
  await execGit(dir, ["config", "user.email", "test@example.com"], { readonly: false })
  await execGit(dir, ["config", "user.name", "Gitty Conflict UI"], { readonly: false })

  const baseLines = [
    "export const title = 'base-title'",
    "export const sep1 = 1",
    "export const sep2 = 2",
    "export const sep3 = 3",
    "export const sep4 = 4",
    "export const sep5 = 5",
    "export const sep6 = 6",
    "export const sep7 = 7",
    "export const sep8 = 8",
    "export const footer = 'base-footer'",
    "",
  ].join("\n")
  writeFileSync(join(dir, "config.ts"), baseLines)
  await execGit(dir, ["add", "."], { readonly: false })
  await execGit(dir, ["commit", "-m", "base"], { readonly: false })

  await execGit(dir, ["checkout", "-b", "feature"], { readonly: false })
  writeFileSync(
    join(dir, "config.ts"),
    baseLines
      .replace("base-title", "incoming-title")
      .replace("base-footer", "incoming-footer"),
  )
  await execGit(dir, ["commit", "-am", "feature edits"], { readonly: false })

  await execGit(dir, ["checkout", "main"], { readonly: false })
  writeFileSync(
    join(dir, "config.ts"),
    baseLines
      .replace("base-title", "current-title")
      .replace("base-footer", "current-footer"),
  )
  await execGit(dir, ["commit", "-am", "main edits"], { readonly: false })

  await execGit(dir, ["merge", "feature"], {
    readonly: false,
    allowExitCodes: [0, 1],
  })

  return resolveRepo(dir)
}

async function createDeleteModifyConflictRepo() {
  const dir = mkdtempSync(join(tmpdir(), "gitty-ui-du-conflict-"))
  tempDirs.push(dir)
  await execGit(dir, ["init", "-b", "main"], { readonly: false })
  await execGit(dir, ["config", "user.email", "test@example.com"], { readonly: false })
  await execGit(dir, ["config", "user.name", "Gitty Conflict UI"], { readonly: false })

  writeFileSync(join(dir, "removed.ts"), "export const v = 1\n")
  await execGit(dir, ["add", "."], { readonly: false })
  await execGit(dir, ["commit", "-m", "base"], { readonly: false })

  await execGit(dir, ["checkout", "-b", "incoming-edit"], { readonly: false })
  writeFileSync(join(dir, "removed.ts"), "export const v = 2\n")
  await execGit(dir, ["commit", "-am", "incoming edit"], { readonly: false })

  await execGit(dir, ["checkout", "main"], { readonly: false })
  unlinkSync(join(dir, "removed.ts"))
  await execGit(dir, ["commit", "-am", "delete on main"], { readonly: false })

  await execGit(dir, ["merge", "incoming-edit"], {
    readonly: false,
    allowExitCodes: [0, 1],
  })

  return resolveRepo(dir)
}

describe("App merge conflict resolution TUI", () => {
  test("renders MERGE CHANGES, inline CodeLens, 3-way toggle, per-conflict accept, undo, and manual stage guard", async () => {
    const repo = await createMergeConflictRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, {
      width: 140,
      height: 32,
    })

    try {
      const initial = await waitForUi(
        setup,
        (f) =>
          f.includes("[MERGING: feature]") &&
          f.includes("MERGE CHANGES") &&
          f.includes("[CONFLICT]") &&
          f.includes("[2 left]") &&
          f.includes("[1: Accept Current]") &&
          f.includes("[2: Accept Incoming]") &&
          f.includes("[3: Accept Both]"),
      )
      expect(initial).toContain("(1 conflict)")
      expect(initial).toContain("current-title")
      expect(initial).toContain("incoming-title")
      expect(initial).toContain("[inline]")

      // Pressing 's' while conflicts remain blocks staging and shows error toast
      setup.mockInput.pressKey("s")
      await waitForUi(setup, (f) => f.includes("unresolved conflicts remain in config.ts"))

      // Toggle to 3-way merge editor with 'v' and back to inline with 'v'
      setup.mockInput.pressKey("v")
      const threeWay = await waitForUi(
        setup,
        (f) =>
          f.includes("[3-way]") &&
          f.includes("Incoming (feature)") &&
          f.includes("Current (HEAD)") &&
          f.includes("Result (config.ts — 2 left)"),
      )
      expect(threeWay).toContain("[1: Accept Current]")
      expect(threeWay).toContain("[2: Accept Incoming]")

      setup.mockInput.pressKey("v")
      await waitForUi(setup, (f) => f.includes("[inline]") && f.includes("── Conflict 1/2 ──"))

      // Press '1' to accept Current on Conflict 1 -> 1 left
      setup.mockInput.pressKey("1")
      await waitForUi(setup, (f) => f.includes("[1 left]") && f.includes("── Conflict 1/1 ──"))

      // Press Cmd+z to undo -> back to 2 left
      setup.mockInput.pressKey("z", { ctrl: true })
      await waitForUi(
        setup,
        (f) => f.includes("Undid conflict 1 (current) in config.ts") && f.includes("[2 left]"),
      )

      // Resolve conflict 1 with Current ('1') and conflict 2 with Incoming ('2')
      setup.mockInput.pressKey("1")
      await waitForUi(setup, (f) => f.includes("[1 left]"))
      setup.mockInput.pressKey("2")
      const resolvedFrame = await waitForUi(
        setup,
        (f) =>
          f.includes("All conflicts resolved in config.ts") &&
          f.includes("[Stage Resolved (s)]") &&
          f.includes("[Resolved]"),
      )
      // File stays in MERGE CHANGES until manually staged
      expect(resolvedFrame).toContain("MERGE CHANGES")
      expect(resolvedFrame).toContain("current-title")
      expect(resolvedFrame).toContain("incoming-footer")

      // Press 's' to mark resolved (stage) -> moves to STAGED CHANGES
      setup.mockInput.pressKey("s")
      await waitForUi(
        setup,
        (f) =>
          f.includes("Marked config.ts as resolved (staged)") &&
          f.includes("STAGED CHANGES") &&
          !f.includes("MERGE CHANGES"),
      )
    } finally {
      await setup.dispose()
    }
  })

  test("resolves DU non-marker delete/modify conflict and stages resolved file", async () => {
    const repo = await createDeleteModifyConflictRepo()
    const setup = await testRender(<App repo={repo} onExit={() => {}} />, {
      width: 140,
      height: 32,
    })

    try {
      await waitForUi(
        setup,
        (f) =>
          f.includes("MERGE CHANGES") &&
          f.includes("[DU]") &&
          f.includes("[1: Delete (Current)]") &&
          f.includes("[2: Take Incoming]") &&
          f.includes("[3: Delete File]"),
      )

      // Press '2' to restore Incoming version to worktree (unstaged)
      setup.mockInput.pressKey("2")
      await waitForUi(
        setup,
        (f) =>
          f.includes("Applied incoming to removed.ts") &&
          f.includes("[s: Stage Resolved]") &&
          f.includes("export const v = 2"),
      )

      // Press 's' to stage resolved file
      setup.mockInput.pressKey("s")
      await waitForUi(
        setup,
        (f) =>
          f.includes("Marked removed.ts as resolved (staged)") &&
          f.includes("STAGED CHANGES"),
      )
    } finally {
      await setup.dispose()
    }
  })
})
