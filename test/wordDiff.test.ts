import { describe, expect, test } from "bun:test"
import { getTheme, THEME_NAMES } from "../src/theme"
import {
  buildInlineDiffModel,
  computeWordSpans,
  resolveContentWordRanges,
} from "../src/tree/wordDiff"

describe("wordDiff", () => {
  test("highlights exact changed word inside JSX tag", () => {
    const before = "<Button>Simpan</Button>"
    const after = "<Button>Save</Button>"
    const res = computeWordSpans(before, after)

    expect(res).not.toBeNull()
    expect(res!.left.map((s) => before.slice(s.start, s.end))).toEqual(["Simpan"])
    expect(res!.right.map((s) => after.slice(s.start, s.end))).toEqual(["Save"])
  })

  test("keeps punctuation-separated arguments separate while bridging multi-word text", () => {
    const fnBefore = "fn(alpha, beta)"
    const fnAfter = "fn(delta, gamma)"
    const fnRes = computeWordSpans(fnBefore, fnAfter)
    expect(fnRes).not.toBeNull()
    expect(fnRes!.left.map((s) => fnBefore.slice(s.start, s.end))).toEqual(["alpha", "beta"])
    expect(fnRes!.right.map((s) => fnAfter.slice(s.start, s.end))).toEqual(["delta", "gamma"])

    const textBefore = 'title="Simpan sekarang"'
    const textAfter = 'title="Save now"'
    const textRes = computeWordSpans(textBefore, textAfter)
    expect(textRes).not.toBeNull()
    expect(textRes!.left.map((s) => textBefore.slice(s.start, s.end))).toEqual(["Simpan sekarang"])
    expect(textRes!.right.map((s) => textAfter.slice(s.start, s.end))).toEqual(["Save now"])
  })

  test("skips word highlight on unrelated rewritten lines", () => {
    expect(computeWordSpans("const oldName = 1", "return null")).toBeNull()
  })

  test("pairs similar lines across multi-line change blocks and aligns split padding", () => {
    const patch = [
      "diff --git a/a.tsx b/a.tsx",
      "--- a/a.tsx",
      "+++ b/a.tsx",
      "@@ -1,3 +1,4 @@",
      " const header = 1",
      "-const label = <Button>Simpan</Button>",
      "+// save action",
      "+const label = <Button>Save</Button>",
      " const footer = 2",
    ].join("\n")

    const model = buildInlineDiffModel(patch)
    expect(model.unified.map((l) => l.spans.map((s) => l.text.slice(s.start, s.end)))).toEqual([
      [],
      ["Simpan"],
      [],
      ["Save"],
      [],
    ])

    // Split view with an extra wrap-padding empty line inserted before the modified line
    const paddedLeft = ["const header = 1", "", "const label = <Button>Simpan</Button>", "const footer = 2"].join("\n")
    const leftRanges = resolveContentWordRanges(paddedLeft, model.left)
    expect(leftRanges.map((r) => paddedLeft.slice(r.start, r.end))).toEqual(["Simpan"])
    expect(leftRanges[0]?.kind).toBe("remove")

    const paddedRight = ["const header = 1", "// save action", "", "const label = <Button>Save</Button>", "const footer = 2"].join("\n")
    const rightRanges = resolveContentWordRanges(paddedRight, model.right)
    expect(rightRanges.map((r) => paddedRight.slice(r.start, r.end))).toEqual(["Save"])
    expect(rightRanges[0]?.kind).toBe("add")
  })

  test("derives distinct valid word-diff backgrounds for all themes in dark and light modes", () => {
    for (const name of THEME_NAMES) {
      for (const mode of ["dark", "light"] as const) {
        const theme = getTheme(name, mode)
        expect(theme.diffAddedWordBg).toMatch(/^#[0-9a-f]{6}$/i)
        expect(theme.diffRemovedWordBg).toMatch(/^#[0-9a-f]{6}$/i)
        expect(theme.diffAddedWordBg.toLowerCase()).not.toBe(theme.diffAddedBg.toLowerCase())
        expect(theme.diffRemovedWordBg.toLowerCase()).not.toBe(theme.diffRemovedBg.toLowerCase())
      }
    }
  })
})
