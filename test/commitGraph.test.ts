import { expect, test } from "bun:test"
import type { GitCommitGraphItem } from "../src/git/types"
import { filterCommits, graphNode, graphSpans, resolveCommitGraphLayout, stepCommit } from "../src/tree/commitGraph"
import { layoutGraph } from "../src/tree/graphLayout"

function commit(sha: string, subject: string, parents: string[] = []): GitCommitGraphItem {
  return { sha, subject, parents, author: "Ada", relativeDate: "1 day ago", decorations: [], graph: "●", graphColors: [0] }
}
const commits = [commit("aaa", "first"), commit("bbb", "second")]

test("filters by text", () => {
  expect(filterCommits(commits, " SECOND ").map((item) => item.sha)).toEqual(["bbb"])
  expect(filterCommits(commits, "")).toHaveLength(2)
})

test("steps within the list and recovers from a missing selection", () => {
  expect(stepCommit(commits, "aaa", 5)?.sha).toBe("bbb")
  expect(stepCommit(commits, "gone", 1)?.sha).toBe("aaa")
  expect(stepCommit([], "aaa", 1)).toBeUndefined()
})

test("groups graph characters by color and finds a row's own node", () => {
  expect(graphSpans("●─╯", [0, 1, 1], 4)).toEqual([
    { text: "●", color: 0 },
    { text: "─╯", color: 1 },
    { text: " ", color: -1 },
  ])
  expect(graphNode({ graph: "│ ◉", graphColors: [0, -1, 2] })).toEqual({ text: "◉", color: 2 })
  expect(resolveCommitGraphLayout("modal")).toBe("modal")
  expect(resolveCommitGraphLayout("nonsense")).toBe("sidebar")
  expect(resolveCommitGraphLayout(undefined)).toBe("sidebar")
})

test("a straight history is one lane with one color", () => {
  const rows = layoutGraph([commit("c", "c", ["b"]), commit("b", "b", ["a"]), commit("a", "a")])
  expect(rows.map((row) => row.text)).toEqual(["●", "●", "●"])
  expect(rows.map((row) => row.colors)).toEqual([[0], [0], [0]])
})

test("a merge opens a lane that keeps its own color until the branches meet again", () => {
  const rows = layoutGraph([
    commit("m", "merge", ["s", "f"]),
    commit("f", "feature", ["b"]),
    commit("s", "second", ["b"]),
    commit("b", "base"),
  ])
  expect(rows.map((row) => row.text)).toEqual(["◉─╮", "│ ●", "● │", "●─╯"])
  expect(rows.map((row) => row.colors)).toEqual([[0, 1, 1], [0, -1, 1], [0, -1, 1], [0, 1, 1]])
})

test("a branch with no children starts a new lane and joins at the shared parent", () => {
  const rows = layoutGraph([commit("t1", "one", ["b"]), commit("t2", "two", ["b"]), commit("b", "base")])
  expect(rows.map((row) => row.text)).toEqual(["●", "│ ●", "●─╯"])
  expect(rows[1]!.colors).toEqual([0, -1, 1])
})

test("an extra parent that already has a lane is joined in place, and octopus merges cross lanes", () => {
  const rows = layoutGraph([
    commit("x", "x", ["p"]),
    commit("y", "y", ["q"]),
    commit("m", "merge", ["p", "q"]),
    commit("p", "p"),
    commit("q", "q"),
  ])
  expect(rows[2]!.text).toContain("◉")
  expect(rows[2]!.text).toMatch(/[├┤┼]/)
  const octopus = layoutGraph([commit("o", "o", ["a", "b", "c"]), commit("a", "a"), commit("b", "b"), commit("c", "c")])
  expect(octopus[0]!.text).toBe("◉─┬─╮")
  expect(new Set(octopus[0]!.colors.filter((color) => color >= 0)).size).toBe(3)
})

test("a lane that ends under a new branch's curve keeps its own color and shows the crossing", () => {
  const rows = layoutGraph([
    commit("p3", "p3", ["w4", "f2"]),
    commit("f2", "f2", ["f1"]),
    commit("f1", "f1", ["p2"]),
    commit("w4", "w4", ["p2"]),
    commit("p2", "p2", ["w3", "t3"]),
    commit("t3", "t3", ["w3"]),
    commit("w3", "w3"),
  ])
  expect(rows[4]!.text).toBe("◉─┴─╮")
  expect(rows[4]!.colors).toEqual([0, 1, 1, 2, 2])
  expect(rows[6]!.text).toBe("●───╯")
})
