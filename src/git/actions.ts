import { rm } from "node:fs/promises"
import { resolve, sep } from "node:path"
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
