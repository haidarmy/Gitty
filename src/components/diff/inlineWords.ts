import {
  CodeRenderable,
  getTreeSitterClient,
  LineNumberRenderable,
  RGBA,
  type DiffRenderable,
  type OnChunksCallback,
  type TextChunk,
  type TreeSitterClient,
} from "@opentui/core"
import { useEffect, useMemo, type RefObject } from "react"
import {
  buildInlineDiffModel,
  resolveContentWordRanges,
  type InlineDiffLine,
} from "../../tree/wordDiff"

export const PLAINTEXT_FILETYPE = "plaintext"

let cachedTreeSitterClient: TreeSitterClient | null = null

export function getInlineTreeSitterClient(): TreeSitterClient {
  if (cachedTreeSitterClient) return cachedTreeSitterClient
  const base = getTreeSitterClient()
  cachedTreeSitterClient = new Proxy(base, {
    get(target, prop) {
      if (prop === "highlightOnce") {
        return (content: string, filetype: string) => {
          if (filetype === PLAINTEXT_FILETYPE) {
            return Promise.resolve({ highlights: [] })
          }
          return target.highlightOnce(content, filetype)
        }
      }
      const value = Reflect.get(target, prop, target)
      return typeof value === "function" ? value.bind(target) : value
    },
  })
  return cachedTreeSitterClient
}

export function highlightWordChunks(
  chunks: TextChunk[],
  content: string,
  expectedLines: readonly InlineDiffLine[],
  addedWordBg: RGBA,
  removedWordBg: RGBA,
): TextChunk[] {
  const ranges = resolveContentWordRanges(content, expectedLines)
  if (ranges.length === 0) return chunks

  const result: TextChunk[] = []
  let rangeIndex = 0
  let contentOffset = 0

  for (const chunk of chunks) {
    let cursor = 0
    while (cursor < chunk.text.length) {
      const range = ranges[rangeIndex]
      const absolute = contentOffset + cursor

      if (!range) {
        result.push({ ...chunk, text: chunk.text.slice(cursor) })
        break
      }
      if (absolute >= range.end) {
        rangeIndex++
        continue
      }
      if (absolute < range.start) {
        const end = Math.min(chunk.text.length, cursor + range.start - absolute)
        result.push({ ...chunk, text: chunk.text.slice(cursor, end) })
        cursor = end
      } else {
        const end = Math.min(chunk.text.length, cursor + range.end - absolute)
        result.push({
          ...chunk,
          text: chunk.text.slice(cursor, end),
          bg: range.kind === "add" ? addedWordBg : removedWordBg,
        })
        cursor = end
      }
    }
    contentOffset += chunk.text.length
  }

  return result
}

export interface InlineHighlightPlan {
  unified: OnChunksCallback
  left: OnChunksCallback
  right: OnChunksCallback
}

export function createInlineHighlightPlan(
  patch: string,
  addedWordBgHex: string,
  removedWordBgHex: string,
): InlineHighlightPlan {
  const model = buildInlineDiffModel(patch)
  const addedWordBg = RGBA.fromHex(addedWordBgHex)
  const removedWordBg = RGBA.fromHex(removedWordBgHex)

  return {
    unified: (chunks, context) =>
      highlightWordChunks(chunks, context.content, model.unified, addedWordBg, removedWordBg),
    left: (chunks, context) =>
      highlightWordChunks(chunks, context.content, model.left, addedWordBg, removedWordBg),
    right: (chunks, context) =>
      highlightWordChunks(chunks, context.content, model.right, addedWordBg, removedWordBg),
  }
}

export function attachInlineWordHighlights(
  diff: DiffRenderable,
  view: "unified" | "split",
  plan: InlineHighlightPlan,
): void {
  const sides = diff.getChildren().filter((child) => child instanceof LineNumberRenderable)
  for (let sideIndex = 0; sideIndex < sides.length; sideIndex++) {
    const callback =
      view === "unified" ? plan.unified : sideIndex === 0 ? plan.left : plan.right
    for (const child of sides[sideIndex]!.getChildren()) {
      if (!(child instanceof CodeRenderable)) continue
      if (child.onChunks !== callback) {
        child.onChunks = callback
      }
    }
  }
}

export function useInlineWordHighlights(opts: {
  diffRef: RefObject<DiffRenderable | null>
  patchText: string | undefined
  showingDiff: boolean
  view: "unified" | "split"
  wrapMode: "none" | "char"
  filetype: string | undefined
  addedWordBg: string
  removedWordBg: string
}): void {
  const {
    diffRef,
    patchText,
    showingDiff,
    view,
    wrapMode,
    filetype,
    addedWordBg,
    removedWordBg,
  } = opts
  const plan = useMemo(
    () => (patchText ? createInlineHighlightPlan(patchText, addedWordBg, removedWordBg) : undefined),
    [patchText, addedWordBg, removedWordBg],
  )

  useEffect(() => {
    const diff = diffRef.current
    if (!showingDiff || !plan || !diff) return
    attachInlineWordHighlights(diff, view, plan)
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled && !diff.isDestroyed) {
        attachInlineWordHighlights(diff, view, plan)
      }
    })
    return () => {
      cancelled = true
    }
  }, [diffRef, showingDiff, view, wrapMode, filetype, plan])
}
