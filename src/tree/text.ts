import type { DiffSource } from "../git/types"
import type { GitFileEntry } from "../git/types"

export function truncateMiddle(text: string, maxWidth: number): string {
  if (maxWidth <= 0) return ""
  if (text.length <= maxWidth) return text
  if (maxWidth <= 3) return text.slice(0, maxWidth)
  const keep = maxWidth - 1
  const head = Math.ceil(keep / 2)
  const tail = Math.floor(keep / 2)
  return `${text.slice(0, head)}…${text.slice(text.length - tail)}`
}

export function truncateEnd(text: string, maxWidth: number): string {
  if (maxWidth <= 0) return ""
  if (text.length <= maxWidth) return text
  return maxWidth === 1 ? "…" : `${text.slice(0, maxWidth - 1)}…`
}

export function computePatchStats(files: readonly GitFileEntry[]): {
  files: number
  additions: number
  deletions: number
} {
  let additions = 0
  let deletions = 0
  const uniquePaths = new Set<string>()
  for (const f of files) {
    uniquePaths.add(f.path)
    additions += f.additions
    deletions += f.deletions
  }
  return { files: uniquePaths.size, additions, deletions }
}

/** Short name of what a non-working source shows: a commit hash, branch or stash ref. */
export function sourceContext(source: DiffSource): string | undefined {
  if (source.mode === "working") return undefined
  if (source.mode === "stash") return source.ref
  return source.kind === "commit" ? source.label.split(" ")[0] : source.ref
}

/** What the bottom bar says while the pointer is on the hash in the file list title: the hash is already there, so only the subject. */
export function sourceHint(source: DiffSource): string | undefined {
  if (source.mode === "working") return undefined
  return source.label.replace(/^[0-9a-f]{7,40}\s+(?!↔)/, "")
}
