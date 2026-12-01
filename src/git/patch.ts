import { execGit } from "./exec"
import { loadBinaryImageDiff } from "./binary"
import type { DiffSource, GitFileEntry, PatchResult } from "./types"

// ponytail: ceiling 8k lines to avoid native render stall; virtualize chunks if larger diffs needed
export const MAX_PATCH_LINES = 8000

export async function loadFilePatch(
  root: string,
  entry: GitFileEntry,
  source: DiffSource,
): Promise<PatchResult> {
  if (source.mode === "working" && entry.section === "conflicts") {
    return { patch: "", binary: entry.binary, truncated: false, empty: true, totalLines: 0 }
  }

  if (entry.binary) {
    const imageDiff = await loadBinaryImageDiff(root, entry, source)
    return { patch: "", binary: true, truncated: false, empty: false, totalLines: 0, imageDiff }
  }

  let rawPatch = ""
  if (source.mode === "working") {
    if (entry.section === "staged") {
      const res = await execGit(root, [
        "diff",
        "--cached",
        "--no-color",
        "--no-ext-diff",
        "-U999999",
        "--",
        entry.path,
      ])
      rawPatch = res.stdout
    } else if (entry.section === "changes") {
      const res = await execGit(root, [
        "diff",
        "--no-color",
        "--no-ext-diff",
        "-U999999",
        "--",
        entry.path,
      ])
      rawPatch = res.stdout
    } else {
      const res = await execGit(
        root,
        ["diff", "--no-index", "--no-color", "-U999999", "--", "/dev/null", entry.path],
        { allowExitCodes: [0, 1] },
      )
      rawPatch = res.stdout
    }
  } else if (source.mode === "stash") {
    if (entry.section === "untracked") {
      const res = await execGit(root, [
        "diff-tree",
        "-p",
        "--root",
        "--no-commit-id",
        "--no-color",
        "--no-ext-diff",
        "-U999999",
        `${source.oid}^3`,
        "--",
        entry.path,
      ])
      rawPatch = res.stdout
    } else {
      const res = await execGit(
        root,
        ["diff", "--no-color", "--no-ext-diff", "-U999999", `${source.oid}^1`, source.oid, "--", entry.path],
        { allowExitCodes: [0, 128] },
      )
      if (res.exitCode !== 0) {
        const fallback = await execGit(root, [
          "diff-tree",
          "-p",
          "--root",
          "--no-commit-id",
          "--no-color",
          "--no-ext-diff",
          "-U999999",
          source.oid,
          "--",
          entry.path,
        ])
        rawPatch = fallback.stdout
      } else {
        rawPatch = res.stdout
      }
    }
  } else {
    const res = await execGit(
      root,
      ["diff", "--no-color", "--no-ext-diff", "-U999999", source.range, "--", entry.path],
      { allowExitCodes: [0, 128] },
    )
    if (res.exitCode !== 0) {
      const fallback = await execGit(root, [
        "show",
        "--format=",
        "--no-color",
        "-U999999",
        source.ref,
        "--",
        entry.path,
      ])
      rawPatch = fallback.stdout
    } else {
      rawPatch = res.stdout
    }
  }

  const binary = /^Binary files /m.test(rawPatch) || /^GIT binary patch$/m.test(rawPatch)
  if (binary) {
    const imageDiff = await loadBinaryImageDiff(root, entry, source)
    return { patch: "", binary: true, truncated: false, empty: false, totalLines: 0, imageDiff }
  }

  if (rawPatch.trim().length === 0) {
    return { patch: "", binary: false, truncated: false, empty: true, totalLines: 0 }
  }

  const lines = rawPatch.split("\n")
  const totalLines = lines.length
  const truncated = totalLines > MAX_PATCH_LINES
  const patch = truncated ? `${lines.slice(0, MAX_PATCH_LINES).join("\n")}\n` : rawPatch

  return {
    patch,
    binary: false,
    truncated,
    empty: false,
    totalLines,
  }
}
