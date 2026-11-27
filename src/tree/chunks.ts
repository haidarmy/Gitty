import type { DiffChunk } from "./types"

interface ParsedHunkLine {
  type: " " | "-" | "+" | "\\"
  text: string
  oldLine: number
  newLine: number
}

const HUNK_HEADER_RE = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/
const CHUNK_CONTEXT_LINES = 3

export function computeDiffChunks(
  patch: string,
  view: "split" | "unified" = "unified",
): DiffChunk[] {
  if (!patch) return []
  const rawLines = patch.split("\n")
  if (rawLines.length > 0 && rawLines[rawLines.length - 1] === "") {
    rawLines.pop()
  }

  const fileHeaders: string[] = []
  const hunks: ParsedHunkLine[][] = []
  let currentHunk: ParsedHunkLine[] | null = null
  let oldLine = 1
  let newLine = 1

  for (const line of rawLines) {
    const match = HUNK_HEADER_RE.exec(line)
    if (match) {
      oldLine = Number(match[1])
      newLine = Number(match[3])
      currentHunk = []
      hunks.push(currentHunk)
      continue
    }
    if (!currentHunk) {
      fileHeaders.push(line)
      continue
    }
    const ch = line[0]
    if (ch === " ") {
      currentHunk.push({ type: " ", text: line, oldLine, newLine })
      oldLine++
      newLine++
    } else if (ch === "-") {
      currentHunk.push({ type: "-", text: line, oldLine, newLine })
      oldLine++
    } else if (ch === "+") {
      currentHunk.push({ type: "+", text: line, oldLine, newLine })
      newLine++
    } else if (ch === "\\") {
      currentHunk.push({ type: "\\", text: line, oldLine, newLine })
    }
  }

  const chunks: DiffChunk[] = []
  let row = 0

  for (const hunkLines of hunks) {
    let i = 0
    while (i < hunkLines.length) {
      const entry = hunkLines[i]!
      if (entry.type === " ") {
        row++
        i++
        continue
      }
      if (entry.type === "\\") {
        i++
        continue
      }

      const blockStart = i
      const startRow = row
      let removes = 0
      let adds = 0
      while (i < hunkLines.length) {
        const cur = hunkLines[i]!
        if (cur.type === "-") {
          removes++
          i++
        } else if (cur.type === "+") {
          adds++
          i++
        } else if (cur.type === "\\") {
          i++
        } else {
          break
        }
      }
      const blockEnd = i - 1
      const rowSpan = view === "split" ? Math.max(removes, adds) : removes + adds
      const endRow = startRow + Math.max(0, rowSpan - 1)

      let ctxStart = blockStart
      let ctxBeforeCount = 0
      while (ctxStart > 0 && ctxBeforeCount < CHUNK_CONTEXT_LINES) {
        const prev = hunkLines[ctxStart - 1]!
        if (prev.type === " ") {
          ctxStart--
          ctxBeforeCount++
        } else if (prev.type === "\\") {
          ctxStart--
        } else {
          break
        }
      }
      while (ctxStart < blockStart && hunkLines[ctxStart]!.type === "\\") {
        ctxStart++
      }

      let ctxEnd = blockEnd
      let ctxAfterCount = 0
      while (ctxEnd + 1 < hunkLines.length && ctxAfterCount < CHUNK_CONTEXT_LINES) {
        const next = hunkLines[ctxEnd + 1]!
        if (next.type === " ") {
          ctxEnd++
          ctxAfterCount++
        } else if (next.type === "\\") {
          ctxEnd++
        } else {
          break
        }
      }
      if (ctxEnd + 1 < hunkLines.length && hunkLines[ctxEnd + 1]!.type === "\\") {
        ctxEnd++
      }

      const slice = hunkLines.slice(ctxStart, ctxEnd + 1)
      let oldCount = 0
      let newCount = 0
      for (const s of slice) {
        if (s.type === " " || s.type === "-") oldCount++
        if (s.type === " " || s.type === "+") newCount++
      }
      const first = slice[0]!
      const chunkOldStart = oldCount === 0 ? Math.max(0, first.oldLine - 1) : first.oldLine
      const chunkNewStart = newCount === 0 ? Math.max(0, first.newLine - 1) : first.newLine
      const chunkPatch = [
        ...fileHeaders,
        `@@ -${chunkOldStart},${oldCount} +${chunkNewStart},${newCount} @@`,
        ...slice.map((s) => s.text),
        "",
      ].join("\n")

      chunks.push({
        index: chunks.length,
        scrollRow: Math.max(0, startRow - 2),
        startRow,
        endRow,
        oldStart: chunkOldStart,
        oldCount,
        newStart: chunkNewStart,
        newCount,
        additions: adds,
        deletions: removes,
        patch: chunkPatch,
      })

      row += rowSpan
    }
  }

  return chunks
}

export function findChunkAtRow(
  chunks: readonly DiffChunk[],
  row: number,
): DiffChunk | undefined {
  if (chunks.length === 0) return undefined
  let best: DiffChunk | undefined
  let bestDist = Infinity
  for (const chunk of chunks) {
    if (row >= chunk.startRow && row <= chunk.endRow) {
      return chunk
    }
    const dist = Math.min(Math.abs(row - chunk.startRow), Math.abs(row - chunk.endRow))
    if (dist < bestDist) {
      bestDist = dist
      best = chunk
    }
  }
  return best
}

export function computeHunkOffsets(
  patch: string,
  view: "split" | "unified" = "unified",
): number[] {
  return computeDiffChunks(patch, view).map((c) => c.scrollRow)
}

export function countHunks(patch: string): number {
  return computeDiffChunks(patch, "unified").length
}
