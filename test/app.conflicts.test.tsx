import { testRender } from "@opentui/react/test-utils"
import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, unlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { App } from "../src/App"
import { execGit, resolveRepo } from "../src/git/exec"
import { cleanupTestHarness, hasState, hasView, inSection, takeToast, tempDirs, toastText, waitForUi } from "./helpers"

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
          hasState(f, "merging feature") &&
          f.includes("Merge changes") &&
          inSection(f, "conflict") &&
          f.includes("2 left") &&
          f.includes("1 accept current") &&
          f.includes("2 accept incoming") &&
          f.includes("3 accept both"),
      )
      expect(hasState(initial, "1 conflict")).toBe(true)
      expect(initial).toContain("current-title")
      expect(initial).toContain("incoming-title")
      expect(hasView(initial, "inline")).toBe(true)

      // Pressing 's' while conflicts remain blocks staging and shows error toast
      setup.mockInput.pressKey("s")
      await waitForUi(setup, (f) => toastText(f).includes("unresolved conflicts remain in config.ts"))

      // Toggle to 3-way merge editor with 'v' and back to inline with 'v'
      setup.mockInput.pressKey("v")
      await takeToast(setup, "3-way merge editor")
      const threeWay = await waitForUi(
        setup,
        (f) =>
          hasView(f, "3-way") &&
          f.includes("Incoming feature") &&
          f.includes("Current HEAD") &&
          f.includes("Result (config.ts — 2 left)"),
      )
      expect(threeWay).toContain("1 accept current")
      expect(threeWay).toContain("2 accept incoming")

      setup.mockInput.pressKey("v")
      await takeToast(setup, "inline CodeLens")
      await waitForUi(setup, (f) => hasView(f, "inline") && f.includes("Conflict 1/2"))

      // Press '1' to accept Current on Conflict 1 -> 1 left
      setup.mockInput.pressKey("1")
      await takeToast(setup, "Resolved conflict 1")
      await waitForUi(setup, (f) => f.includes("1 left") && f.includes("Conflict 1/1"))

      // Press Cmd+z to undo -> back to 2 left
      setup.mockInput.pressKey("z", { ctrl: true })
      await takeToast(setup, "Undid conflict 1 (current) in config.ts")
      await waitForUi(setup, (f) => f.includes("2 left"))

      // Resolve conflict 1 with Current ('1') and conflict 2 with Incoming ('2')
      setup.mockInput.pressKey("1")
      await takeToast(setup, "Resolved conflict 1")
      await waitForUi(setup, (f) => f.includes("1 left"))
      setup.mockInput.pressKey("2")
      await takeToast(setup, "All conflicts resolved in config.ts")
      const resolvedFrame = await waitForUi(
        setup,
        (f) =>
          f.includes("s stage resolved") &&
          f.includes("resolved  stage"),
      )
      // File stays in MERGE CHANGES until manually staged
      expect(resolvedFrame).toContain("Merge changes")
      expect(resolvedFrame).toContain("current-title")
      expect(resolvedFrame).toContain("incoming-footer")

      // Press 's' to mark resolved (stage) -> moves to STAGED CHANGES
      setup.mockInput.pressKey("s")
      await takeToast(setup, "Marked config.ts as resolved (staged)")
      await waitForUi(setup, (f) => f.includes("▾ Staged") && !f.includes("Merge changes"))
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
          f.includes("Merge changes") &&
          f.includes("DU Deleted in HEAD") &&
          f.includes("1 delete (current)") &&
          f.includes("2 take incoming") &&
          f.includes("3 delete file"),
      )

      // Press '2' to restore Incoming version to worktree (unstaged)
      setup.mockInput.pressKey("2")
      await waitForUi(
        setup,
        (f) =>
          f.includes("Applied incoming to removed.ts") &&
          f.includes("s stage resolved") &&
          f.includes("export const v = 2"),
      )

      // Press 's' to stage resolved file
      setup.mockInput.pressKey("s")
      await waitForUi(
        setup,
        (f) =>
          f.includes("Marked removed.ts as resolved (staged)") &&
          f.includes("▾ Staged"),
      )
    } finally {
      await setup.dispose()
    }
  })
})
