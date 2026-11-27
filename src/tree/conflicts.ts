export type ConflictChoice = "current" | "incoming" | "both" | "both-reverse" | "base"

export interface ConflictRegion {
  index: number
  startLine: number
  endLine: number
  currentLabel: string
  incomingLabel: string
  baseLabel?: string
  currentLines: string[]
  baseLines?: string[]
  incomingLines: string[]
}

export type ConflictSegment =
  | { kind: "common"; startLine: number; lines: string[] }
  | { kind: "conflict"; region: ConflictRegion }

export interface ParsedConflictFile {
  lines: string[]
  eol: "\r\n" | "\n"
  trailingNewline: boolean
  regions: ConflictRegion[]
  segments: ConflictSegment[]
  lineCount: number
}

const START_MARKER = /^<{7}(?: (.*))?$/
const BASE_MARKER = /^\|{7}(?: (.*))?$/
const DIVIDER_MARKER = /^={7}$/
const END_MARKER = /^>{7}(?: (.*))?$/

const HAS_START_RE = /^<{7}(?: [^\r\n]*)?\r?$/m
const HAS_END_RE = /^>{7}(?: [^\r\n]*)?\r?$/m

export function hasConflictMarkers(text: string): boolean {
  return HAS_START_RE.test(text) && HAS_END_RE.test(text)
}

function reconstructText(lines: readonly string[], eol: "\r\n" | "\n", trailingNewline: boolean): string {
  if (lines.length === 0) return ""
  return lines.join(eol) + (trailingNewline ? eol : "")
}

export function parseConflictMarkers(text: string): ParsedConflictFile {
  const eol: "\r\n" | "\n" = text.includes("\r\n") ? "\r\n" : "\n"
  const trailingNewline = text.endsWith("\n")
  let lines: string[]
  if (text.length === 0) {
    lines = []
  } else {
    lines = text.split(/\r?\n/)
    if (trailingNewline) lines.pop()
  }

  const regions: ConflictRegion[] = []
  const segments: ConflictSegment[] = []

  let commonStart = 0
  let commonLines: string[] = []

  const flushCommon = () => {
    if (commonLines.length > 0) {
      segments.push({ kind: "common", startLine: commonStart, lines: commonLines })
      commonLines = []
    }
  }

  let state: "common" | "current" | "base" | "incoming" = "common"
  let startLine = 0
  let currentLabel = "HEAD"
  let baseLabel: string | undefined
  let currentLines: string[] = []
  let baseLines: string[] | undefined
  let incomingLines: string[] = []

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    if (state === "common") {
      const m = START_MARKER.exec(line)
      if (m) {
        flushCommon()
        state = "current"
        startLine = i
        currentLabel = m[1]?.trim() || "HEAD"
        baseLabel = undefined
        currentLines = []
        baseLines = undefined
        incomingLines = []
      } else {
        if (commonLines.length === 0) commonStart = i
        commonLines.push(line)
      }
      continue
    }

    if (state === "current") {
      const bm = BASE_MARKER.exec(line)
      if (bm) {
        baseLabel = bm[1]?.trim() || "Base"
        baseLines = []
        state = "base"
        continue
      }
      if (DIVIDER_MARKER.test(line)) {
        state = "incoming"
        continue
      }
      currentLines.push(line)
      continue
    }

    if (state === "base") {
      if (DIVIDER_MARKER.test(line)) {
        state = "incoming"
        continue
      }
      baseLines!.push(line)
      continue
    }

    const em = END_MARKER.exec(line)
    if (em) {
      const region: ConflictRegion = {
        index: regions.length,
        startLine,
        endLine: i,
        currentLabel,
        incomingLabel: em[1]?.trim() || "Incoming",
        ...(baseLines !== undefined ? { baseLabel, baseLines } : {}),
        currentLines,
        incomingLines,
      }
      regions.push(region)
      segments.push({ kind: "conflict", region })
      state = "common"
      continue
    }
    incomingLines.push(line)
  }

  if (state !== "common") {
    segments.push({ kind: "common", startLine, lines: lines.slice(startLine) })
  } else {
    flushCommon()
  }

  return {
    lines,
    eol,
    trailingNewline,
    regions,
    segments,
    lineCount: lines.length,
  }
}

function selectRegionLines(region: ConflictRegion, choice: ConflictChoice): string[] | undefined {
  switch (choice) {
    case "current":
      return region.currentLines
    case "incoming":
      return region.incomingLines
    case "both":
      return [...region.currentLines, ...region.incomingLines]
    case "both-reverse":
      return [...region.incomingLines, ...region.currentLines]
    case "base":
      return region.baseLines
  }
}

export function applyConflictResolution(
  parsed: ParsedConflictFile,
  regionIndex: number,
  choice: ConflictChoice,
): string {
  const region = parsed.regions[regionIndex]
  if (!region) return reconstructText(parsed.lines, parsed.eol, parsed.trailingNewline)
  const replacement = selectRegionLines(region, choice)
  if (!replacement) return reconstructText(parsed.lines, parsed.eol, parsed.trailingNewline)
  const nextLines = [
    ...parsed.lines.slice(0, region.startLine),
    ...replacement,
    ...parsed.lines.slice(region.endLine + 1),
  ]
  return reconstructText(nextLines, parsed.eol, parsed.trailingNewline)
}

export function applyAllConflictResolutions(
  parsed: ParsedConflictFile,
  choice: ConflictChoice,
): string {
  if (parsed.regions.length === 0) {
    return reconstructText(parsed.lines, parsed.eol, parsed.trailingNewline)
  }
  const out: string[] = []
  for (const seg of parsed.segments) {
    if (seg.kind === "common") {
      out.push(...seg.lines)
    } else {
      const replacement = selectRegionLines(seg.region, choice)
      if (replacement) {
        out.push(...replacement)
      } else {
        out.push(...parsed.lines.slice(seg.region.startLine, seg.region.endLine + 1))
      }
    }
  }
  return reconstructText(out, parsed.eol, parsed.trailingNewline)
}

export function computeInlineConflictRowOffsets(parsed: ParsedConflictFile): number[] {
  const offsets: number[] = []
  let row = 0
  for (const seg of parsed.segments) {
    if (seg.kind === "common") {
      row += seg.lines.length
    } else {
      offsets.push(row)
      const r = seg.region
      row +=
        1 + // divider/title
        1 + // CodeLens action bar
        1 + // Current header
        Math.max(1, r.currentLines.length) +
        (r.baseLines ? 1 + Math.max(1, r.baseLines.length) : 0) +
        1 + // separator
        Math.max(1, r.incomingLines.length) +
        1 // Incoming footer
    }
  }
  return offsets
}
