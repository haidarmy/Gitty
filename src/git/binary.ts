import { imageInfo, type ImageInfo } from "@opentui/core"
import { lstatSync } from "node:fs"
import { isAbsolute, resolve, sep } from "node:path"
import { execGit } from "./exec"
import type { BinaryImageDiff, BinaryImageSide, DiffSource, GitFileEntry } from "./types"

export const MAX_BINARY_PREVIEW_BYTES = 64 * 1024 * 1024

export function isImagePath(path: string): boolean {
  return /\.(gif|jpe?g|png|webp)$/i.test(path)
}

async function collectBytes(
  stream: ReadableStream<Uint8Array>,
  maxBytes: number,
  onTooLarge?: () => void,
): Promise<Uint8Array | null> {
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (size + value.byteLength > maxBytes) {
      onTooLarge?.()
      await reader.cancel()
      return null
    }
    chunks.push(value)
    size += value.byteLength
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

export async function readGitBlob(root: string, spec: string): Promise<BinaryImageSide | undefined> {
  const proc = Bun.spawn(["git", "cat-file", "-p", spec], {
    cwd: root,
    env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" },
    stdout: "pipe",
    stderr: "pipe",
  })
  const [bytes, stderr, exitCode] = await Promise.all([
    collectBytes(proc.stdout, MAX_BINARY_PREVIEW_BYTES, () => proc.kill()),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  if (bytes === null) return { byteSize: MAX_BINARY_PREVIEW_BYTES, tooLarge: true, error: "Image exceeds 64 MiB limit" }
  if (exitCode === 128) return undefined
  if (exitCode !== 0) throw new Error(stderr.trim() || `git cat-file failed (${exitCode})`)
  return { bytes, byteSize: bytes.byteLength, tooLarge: false }
}

async function readWorkingBlob(root: string, path: string): Promise<BinaryImageSide | undefined> {
  const repoRoot = resolve(root)
  const absolutePath = resolve(repoRoot, path)
  if (isAbsolute(path) || !absolutePath.startsWith(`${repoRoot}${sep}`)) return undefined
  try {
    if (!lstatSync(absolutePath).isFile()) return undefined
  } catch {
    return undefined
  }
  const file = Bun.file(absolutePath)
  const byteSize = file.size
  if (byteSize > MAX_BINARY_PREVIEW_BYTES) {
    return { byteSize, tooLarge: true, error: "Image exceeds 64 MiB limit" }
  }
  const bytes = await collectBytes(file.stream(), MAX_BINARY_PREVIEW_BYTES)
  return bytes === null
    ? { byteSize, tooLarge: true, error: "Image exceeds 64 MiB limit" }
    : { bytes, byteSize: bytes.byteLength, tooLarge: false }
}

export function inspectImageSide(side: BinaryImageSide | undefined, path: string): BinaryImageSide | undefined {
  if (!side) return undefined
  if (side.tooLarge) {
    return isImagePath(path) ? side : undefined
  }
  if (!side.bytes || side.bytes.byteLength === 0) return undefined
  try {
    const { width, height, format, hasAlpha } = imageInfo(side.bytes)
    return { ...side, info: { width, height, format, hasAlpha } }
  } catch (err) {
    if (!isImagePath(path)) return undefined
    return {
      ...side,
      bytes: undefined,
      error: err instanceof Error ? err.message : "Unsupported or malformed image",
    }
  }
}

export async function loadBinaryImageDiff(
  root: string,
  entry: GitFileEntry,
  source: DiffSource,
): Promise<BinaryImageDiff | undefined> {
  const path = entry.path
  const oldPath = entry.oldPath ?? path
  if (!isImagePath(path) && !isImagePath(oldPath)) {
    return undefined
  }

  let before: BinaryImageSide | undefined
  let after: BinaryImageSide | undefined

  if (source.mode === "ref") {
    const separator = source.range.includes("...") ? "..." : ".."
    const splitAt = source.range.indexOf(separator)
    if (splitAt === -1) {
      if (entry.status !== "A") before = await readGitBlob(root, `${source.ref}:${oldPath}`)
      if (entry.status !== "D") after = await readWorkingBlob(root, path)
    } else {
      const left = source.range.slice(0, splitAt)
      const right = source.range.slice(splitAt + separator.length)
      let oldRev = left
      if (separator === "...") {
        const mb = await execGit(root, ["merge-base", left, right], { allowExitCodes: [0, 1, 128] })
        if (mb.exitCode === 0 && mb.stdout.trim()) {
          oldRev = mb.stdout.trim()
        }
      }
      if (entry.status !== "A") before = await readGitBlob(root, `${oldRev}:${oldPath}`)
      if (entry.status !== "D") after = await readGitBlob(root, `${right}:${path}`)
    }
  } else if (source.mode === "stash") {
    if (entry.section === "untracked") {
      before = undefined
      after = await readGitBlob(root, `${source.oid}^3:${path}`)
    } else {
      if (entry.status !== "A") before = await readGitBlob(root, `${source.oid}^1:${oldPath}`)
      if (entry.status !== "D") after = await readGitBlob(root, `${source.oid}:${path}`)
    }
  } else if (entry.section === "staged") {
    if (entry.status !== "A") before = await readGitBlob(root, `HEAD:${oldPath}`)
    if (entry.status !== "D") after = await readGitBlob(root, `:${path}`)
  } else if (entry.section === "changes") {
    if (entry.status !== "A") {
      before = (await readGitBlob(root, `:${oldPath}`)) ?? (await readGitBlob(root, `HEAD:${oldPath}`))
    }
    if (entry.status !== "D") after = await readWorkingBlob(root, path)
  } else {
    after = await readWorkingBlob(root, path)
  }

  const beforeImage = inspectImageSide(before, oldPath)
  const afterImage = inspectImageSide(after, path)
  return beforeImage || afterImage ? { before: beforeImage, after: afterImage } : undefined
}
