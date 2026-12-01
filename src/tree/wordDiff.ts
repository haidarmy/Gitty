export interface WordSpan {
  start: number
  end: number
}

export interface InlineDiffLine {
  text: string
  kind: "context" | "add" | "remove" | "empty"
  spans: WordSpan[]
}

export interface InlineDiffModel {
  unified: InlineDiffLine[]
  left: InlineDiffLine[]
  right: InlineDiffLine[]
}

interface Token {
  text: string
  start: number
  end: number
  isWs: boolean
}

const MAX_LINE_LEN = 2000
const MAX_LCS_CELLS = 65_536
const MAX_PAIR_CELLS = 2500
const MIN_SIMILARITY = 0.34
const TOKEN_RE = /[\p{L}\p{N}_$]+|[ \t]+|./gu

function tokenize(text: string): Token[] {
  const tokens: Token[] = []
  for (const match of text.matchAll(TOKEN_RE)) {
    const token = match[0]
    const start = match.index
    tokens.push({
      text: token,
      start,
      end: start + token.length,
      isWs: /^[ \t]+$/.test(token),
    })
  }
  return tokens
}

function countNonWsChars(tokens: readonly Token[]): number {
  let count = 0
  for (const t of tokens) {
    if (!t.isWs) count += t.text.length
  }
  return count
}

function mergeHorizontalWhitespaceBridges(text: string, spans: WordSpan[]): WordSpan[] {
  if (spans.length <= 1) return spans
  const merged: WordSpan[] = [spans[0]!]
  for (let i = 1; i < spans.length; i++) {
    const prev = merged[merged.length - 1]!
    const next = spans[i]!
    const gap = text.slice(prev.end, next.start)
    if (/^[ \t]+$/.test(gap)) {
      prev.end = next.end
    } else {
      merged.push({ ...next })
    }
  }
  return merged
}

function buildSpansFromUnmatched(
  tokens: readonly Token[],
  matched: ReadonlySet<number>,
  text: string,
): WordSpan[] {
  const raw: WordSpan[] = []
  let runStart = -1
  let runEnd = -1
  for (let i = 0; i < tokens.length; i++) {
    if (!matched.has(i)) {
      if (runStart === -1) runStart = tokens[i]!.start
      runEnd = tokens[i]!.end
    } else if (runStart !== -1) {
      raw.push({ start: runStart, end: runEnd })
      runStart = -1
    }
  }
  if (runStart !== -1) {
    raw.push({ start: runStart, end: runEnd })
  }
  return mergeHorizontalWhitespaceBridges(text, raw)
}

export function computeWordSpans(
  before: string,
  after: string,
): { left: WordSpan[]; right: WordSpan[]; score: number } | null {
  if (before === after) return { left: [], right: [], score: 1 }
  if (
    before.length === 0 ||
    after.length === 0 ||
    before.length > MAX_LINE_LEN ||
    after.length > MAX_LINE_LEN
  ) {
    return null
  }

  const left = tokenize(before)
  const right = tokenize(after)

  let prefix = 0
  while (
    prefix < left.length &&
    prefix < right.length &&
    left[prefix]!.text === right[prefix]!.text
  ) {
    prefix++
  }

  let leftEnd = left.length
  let rightEnd = right.length
  while (
    leftEnd > prefix &&
    rightEnd > prefix &&
    left[leftEnd - 1]!.text === right[rightEnd - 1]!.text
  ) {
    leftEnd--
    rightEnd--
  }

  const leftMatched = new Set<number>()
  const rightMatched = new Set<number>()
  for (let i = 0; i < prefix; i++) {
    leftMatched.add(i)
    rightMatched.add(i)
  }
  for (let i = 0; i < left.length - leftEnd; i++) {
    leftMatched.add(leftEnd + i)
    rightMatched.add(rightEnd + i)
  }

  const midLeftLen = leftEnd - prefix
  const midRightLen = rightEnd - prefix
  if (midLeftLen > 0 && midRightLen > 0 && (midLeftLen + 1) * (midRightLen + 1) <= MAX_LCS_CELLS) {
    const width = midRightLen + 1
    const dp = new Uint32Array((midLeftLen + 1) * width)
    for (let i = midLeftLen - 1; i >= 0; i--) {
      for (let j = midRightLen - 1; j >= 0; j--) {
        const idx = i * width + j
        dp[idx] =
          left[prefix + i]!.text === right[prefix + j]!.text
            ? dp[(i + 1) * width + j + 1]! + 1
            : Math.max(dp[(i + 1) * width + j]!, dp[idx + 1]!)
      }
    }
    let i = 0
    let j = 0
    while (i < midLeftLen && j < midRightLen) {
      if (left[prefix + i]!.text === right[prefix + j]!.text) {
        leftMatched.add(prefix + i)
        rightMatched.add(prefix + j)
        i++
        j++
      } else if (dp[(i + 1) * width + j]! >= dp[i * width + j + 1]!) {
        i++
      } else {
        j++
      }
    }
  }

  let matchedNonWs = 0
  for (const idx of leftMatched) {
    const tok = left[idx]!
    if (!tok.isWs) matchedNonWs += tok.text.length
  }
  const totalNonWs = countNonWsChars(left) + countNonWsChars(right)
  const whitespaceOnlyEdit = before.trim() === after.trim() && before.trim().length > 0
  const score = totalNonWs > 0 ? (2 * matchedNonWs) / totalNonWs : 0

  if (!whitespaceOnlyEdit && (matchedNonWs < 2 || score < MIN_SIMILARITY)) {
    return null
  }

  return {
    left: buildSpansFromUnmatched(left, leftMatched, before),
    right: buildSpansFromUnmatched(right, rightMatched, after),
    score: whitespaceOnlyEdit ? 1 : score,
  }
}

function pairChangeLines(
  removed: readonly string[],
  added: readonly string[],
): { removedSpans: WordSpan[][]; addedSpans: WordSpan[][] } {
  const removedSpans: WordSpan[][] = removed.map(() => [])
  const addedSpans: WordSpan[][] = added.map(() => [])
  if (removed.length === 0 || added.length === 0) {
    return { removedSpans, addedSpans }
  }

  if (removed.length === 1 && added.length === 1) {
    const res = computeWordSpans(removed[0]!, added[0]!)
    if (res) {
      removedSpans[0] = res.left
      addedSpans[0] = res.right
    }
    return { removedSpans, addedSpans }
  }

  if (removed.length * added.length > MAX_PAIR_CELLS) {
    const limit = Math.min(removed.length, added.length)
    for (let i = 0; i < limit; i++) {
      const res = computeWordSpans(removed[i]!, added[i]!)
      if (res) {
        removedSpans[i] = res.left
        addedSpans[i] = res.right
      }
    }
    return { removedSpans, addedSpans }
  }

  const rLen = removed.length
  const aLen = added.length
  const cols = aLen + 1
  const pairs = new Array<ReturnType<typeof computeWordSpans>>(rLen * aLen)
  const dp = new Float64Array((rLen + 1) * cols)

  for (let i = rLen - 1; i >= 0; i--) {
    for (let j = aLen - 1; j >= 0; j--) {
      const match = computeWordSpans(removed[i]!, added[j]!)
      pairs[i * aLen + j] = match
      const take = match ? match.score + dp[(i + 1) * cols + j + 1]! : -1
      const skipR = dp[(i + 1) * cols + j]!
      const skipA = dp[i * cols + j + 1]!
      dp[i * cols + j] = Math.max(take, skipR, skipA)
    }
  }

  let i = 0
  let j = 0
  while (i < rLen && j < aLen) {
    const cur = dp[i * cols + j]!
    const match = pairs[i * aLen + j]
    if (match && Math.abs(cur - (match.score + dp[(i + 1) * cols + j + 1]!)) < 1e-9) {
      removedSpans[i] = match.left
      addedSpans[j] = match.right
      i++
      j++
    } else if (dp[(i + 1) * cols + j]! >= dp[i * cols + j + 1]!) {
      i++
    } else {
      j++
    }
  }

  return { removedSpans, addedSpans }
}

export function buildInlineDiffModel(patch: string): InlineDiffModel {
  const result: InlineDiffModel = { unified: [], left: [], right: [] }
  if (!patch) return result

  let changes: Array<{ type: "remove" | "add"; text: string }> = []
  let inHunk = false

  const flushChanges = () => {
    if (changes.length === 0) return
    const removed: string[] = []
    const added: string[] = []
    for (const c of changes) {
      if (c.type === "remove") removed.push(c.text)
      else added.push(c.text)
    }
    const { removedSpans, addedSpans } = pairChangeLines(removed, added)

    let rIdx = 0
    let aIdx = 0
    for (const c of changes) {
      if (c.type === "remove") {
        result.unified.push({ text: c.text, kind: "remove", spans: removedSpans[rIdx]! })
        rIdx++
      } else {
        result.unified.push({ text: c.text, kind: "add", spans: addedSpans[aIdx]! })
        aIdx++
      }
    }

    const rowCount = Math.max(removed.length, added.length)
    for (let i = 0; i < rowCount; i++) {
      result.left.push(
        i < removed.length
          ? { text: removed[i]!, kind: "remove", spans: removedSpans[i]! }
          : { text: "", kind: "empty", spans: [] },
      )
      result.right.push(
        i < added.length
          ? { text: added[i]!, kind: "add", spans: addedSpans[i]! }
          : { text: "", kind: "empty", spans: [] },
      )
    }
    changes = []
  }

  for (const rawLine of patch.split("\n")) {
    if (rawLine.startsWith("@@ ")) {
      flushChanges()
      inHunk = true
      continue
    }
    if (!inHunk) continue

    const marker = rawLine[0]
    if (marker === "-" || marker === "+") {
      changes.push({ type: marker === "-" ? "remove" : "add", text: rawLine.slice(1) })
    } else if (marker === " ") {
      flushChanges()
      const text = rawLine.slice(1)
      result.unified.push({ text, kind: "context", spans: [] })
      result.left.push({ text, kind: "context", spans: [] })
      result.right.push({ text, kind: "context", spans: [] })
    } else if (marker === "\\") {
      continue
    } else {
      flushChanges()
      inHunk = false
    }
  }
  flushChanges()
  return result
}

export interface ContentWordRange {
  start: number
  end: number
  kind: "add" | "remove"
}

export function resolveContentWordRanges(
  content: string,
  expectedLines: readonly InlineDiffLine[],
): ContentWordRange[] {
  const actualLines = content.split("\n")
  const offsets = new Array<number>(actualLines.length)
  let offset = 0
  for (let i = 0; i < actualLines.length; i++) {
    offsets[i] = offset
    offset += actualLines[i]!.length + 1
  }

  const ranges: ContentWordRange[] = []
  let actualIdx = 0
  for (const expected of expectedLines) {
    if (expected.text === "") continue
    while (actualIdx < actualLines.length && actualLines[actualIdx] !== expected.text) {
      actualIdx++
    }
    if (actualIdx >= actualLines.length) break
    if (expected.kind === "add" || expected.kind === "remove") {
      const lineOffset = offsets[actualIdx]!
      for (const span of expected.spans) {
        ranges.push({
          start: lineOffset + span.start,
          end: lineOffset + span.end,
          kind: expected.kind,
        })
      }
    }
    actualIdx++
  }
  return ranges
}
