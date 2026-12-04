import { existsSync } from "node:fs"
import { rm } from "node:fs/promises"
import { dirname, resolve, sep } from "node:path"
import { execGit } from "./exec"
import { resetConflictMarkers } from "./conflicts"
import type { GitFileEntry } from "./types"

export async function stageFile(root: string, path: string): Promise<void> {
  await execGit(root, ["add", "-A", "--", path], { readonly: false })
}

export async function unstageFile(root: string, path: string, hasCommits: boolean): Promise<void> {
  if (hasCommits) {
    await execGit(root, ["restore", "--staged", "--", path], { readonly: false })
  } else {
    await execGit(root, ["rm", "--cached", "-f", "--", path], { readonly: false })
  }
}

export async function stageAll(root: string): Promise<void> {
  await execGit(root, ["add", "-A"], { readonly: false })
}

export async function unstageAll(root: string, hasCommits: boolean): Promise<void> {
  if (hasCommits) {
    await execGit(root, ["reset"], { readonly: false })
  } else {
    await execGit(root, ["rm", "-r", "--cached", "."], { readonly: false })
  }
}

export async function commitChanges(root: string, message: string): Promise<void> {
  const trimmed = message.trim()
  if (!trimmed) {
    throw new Error("Commit message cannot be empty")
  }
  await execGit(root, ["commit", "-m", trimmed], { readonly: false })
}

export async function discardFile(root: string, entry: GitFileEntry): Promise<void> {
  if (entry.section === "staged") {
    throw new Error("Unstage file before discarding")
  }
  if (entry.section === "conflicts") {
    await resetConflictMarkers(root, entry.path)
    return
  }
  if (entry.section === "untracked") {
    const resolvedRoot = resolve(root)
    const resolvedTarget = resolve(resolvedRoot, entry.path)
    if (!resolvedTarget.startsWith(resolvedRoot + sep)) {
      throw new Error(`Refusing to delete path outside repo root: ${entry.path}`)
    }
    await rm(resolvedTarget, { force: true, recursive: true })
    return
  }
  await execGit(root, ["restore", "--worktree", "--", entry.path], { readonly: false })
}

export async function stageChunk(
  root: string,
  entry: GitFileEntry,
  chunkPatch: string,
): Promise<void> {
  if (entry.section === "untracked") {
    await stageFile(root, entry.path)
    return
  }
  await execGit(root, ["apply", "--cached", "--unidiff-zero", "-"], {
    readonly: false,
    stdin: chunkPatch,
  })
}

export async function unstageChunk(
  root: string,
  entry: GitFileEntry,
  chunkPatch: string,
  hasCommits: boolean,
): Promise<void> {
  if (entry.section !== "staged") {
    throw new Error("Chunk is not staged")
  }
  if (!hasCommits && entry.status === "A") {
    await execGit(root, ["apply", "--cached", "--reverse", "--unidiff-zero", "-"], {
      readonly: false,
      stdin: chunkPatch,
    })
    return
  }
  await execGit(root, ["apply", "--cached", "--reverse", "--unidiff-zero", "-"], {
    readonly: false,
    stdin: chunkPatch,
  })
}

export async function revertChunk(
  root: string,
  entry: GitFileEntry,
  chunkPatch: string,
): Promise<void> {
  if (entry.section === "staged") {
    throw new Error("Unstage chunk before reverting")
  }
  if (entry.section === "untracked") {
    await discardFile(root, entry)
    return
  }
  await execGit(root, ["apply", "--reverse", "--unidiff-zero", "-"], {
    readonly: false,
    stdin: chunkPatch,
  })
}

export function parseEditorCommand(editor: string): string[] {
  const matches = editor.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g)
  if (!matches || matches.length === 0) return ["vi"]
  return matches.map((m) => m.replace(/^['"]|['"]$/g, ""))
}

export async function resolveEditorCommand(root: string): Promise<string[]> {
  const envEditor = process.env.VISUAL?.trim() || process.env.EDITOR?.trim()
  if (envEditor) return parseEditorCommand(envEditor)

  try {
    const { stdout, exitCode } = await execGit(root, ["config", "--get", "core.editor"], {
      allowExitCodes: [0, 1],
    })
    const gitEditor = exitCode === 0 ? stdout.trim() : ""
    if (gitEditor) return parseEditorCommand(gitEditor)
  } catch {
    // ignore git config lookup failure
  }

  if (!process.env.SSH_CONNECTION && !process.env.SSH_TTY && Bun.which("code")) {
    return ["code", "--wait"]
  }
  return ["vi"]
}

export interface EditorRenderer {
  suspend?: () => Promise<void>
  resume?: () => Promise<void>
}

export async function openInEditor(
  root: string,
  filePath: string,
  renderer?: EditorRenderer,
): Promise<void> {
  const resolvedRoot = resolve(root)
  const fullPath = resolve(resolvedRoot, filePath)
  if (!fullPath.startsWith(resolvedRoot + sep)) {
    throw new Error(`Refusing to open path outside repo root: ${filePath}`)
  }
  if (!existsSync(fullPath)) {
    throw new Error(`File does not exist on disk: ${filePath}`)
  }
  const [cmd, ...args] = await resolveEditorCommand(root)
  args.push(fullPath)

  let suspended = false
  if (renderer?.suspend) {
    try {
      await renderer.suspend()
      suspended = true
    } catch (err) {
      // testRender skips terminal setup, so suspend() throws there.
      if (!(err instanceof Error) || !err.message.includes("completed terminal setup")) {
        throw err
      }
    }
  }
  try {
    const proc = Bun.spawn([cmd, ...args], {
      stdin: "inherit",
      stdout: "inherit",
      stderr: "inherit",
      cwd: root,
      env: process.env,
    })
    const exitCode = await proc.exited
    if (exitCode !== 0) {
      throw new Error(`Editor exited with code ${exitCode}`)
    }
  } finally {
    if (suspended) {
      await renderer?.resume?.()
    }
  }
}

export function resolveRevealCommand(
  fullPath: string,
  exists: boolean,
  platform: NodeJS.Platform = process.platform,
): string[] {
  if (platform === "darwin") {
    return exists ? ["open", "-g", "-R", fullPath] : ["open", "-g", dirname(fullPath)]
  }
  if (platform === "win32") {
    return exists ? ["explorer", `/select,${fullPath}`] : ["explorer", dirname(fullPath)]
  }
  return ["xdg-open", dirname(fullPath)]
}

export async function revealInFileManager(root: string, filePath: string): Promise<void> {
  const resolvedRoot = resolve(root)
  const fullPath = resolve(resolvedRoot, filePath)
  if (!fullPath.startsWith(resolvedRoot + sep)) {
    throw new Error(`Refusing to reveal path outside repo root: ${filePath}`)
  }
  const exists = existsSync(fullPath)
  if (!exists && !existsSync(dirname(fullPath))) {
    throw new Error(`File does not exist on disk: ${filePath}`)
  }
  const [cmd, ...args] = resolveRevealCommand(fullPath, exists)
  const proc = Bun.spawn([cmd, ...args], {
    stdin: "ignore",
    stdout: "ignore",
    stderr: "pipe",
    cwd: root,
    env: process.env,
  })
  const [stderr, exitCode] = await Promise.all([new Response(proc.stderr).text(), proc.exited])
  if (exitCode !== 0 && !(process.platform === "win32" && exitCode === 1)) {
    throw new Error(stderr.trim() || `Failed to reveal ${filePath} (exit ${exitCode})`)
  }
}

export async function stagePaths(root: string, paths: readonly string[]): Promise<void> {
  if (paths.length === 0) return
  await execGit(root, ["add", "-A", "--", ...paths], { readonly: false })
}

/** Discards each entry through `discardFile`, so its staged and repo-root guards still hold. */
export async function discardFiles(root: string, entries: readonly GitFileEntry[]): Promise<void> {
  for (const entry of entries) await discardFile(root, entry)
}
