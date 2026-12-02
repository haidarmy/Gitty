import type { GitCommitGraphItem } from "../git/types"

/** Distinct lane colors; the UI folds each slot onto a theme token. */
export const GRAPH_COLORS = 8

export interface GraphRow {
  /** Two characters per lane: `│` lines, `●` / `◉` nodes and the curves that join lanes. */
  text: string
  /** Lane color slot per character, or -1 for blank cells. */
  colors: number[]
}

interface Lane {
  sha: string
  color: number
}

interface Cell {
  char: string
  color: number
}

const CROSSING: Record<string, string> = { "│": "┼", "╮": "┬", "╯": "┴" }

/**
 * Lays out a topologically ordered history the way VS Code draws its graph: one row per commit, one
 * color per lane. A lane keeps its color from where a branch starts to where it ends, and the first
 * parent stays in the commit's own lane so the main line keeps its place on the left.
 */
export function layoutGraph(commits: readonly Pick<GitCommitGraphItem, "sha" | "parents">[]): GraphRow[] {
  const lanes: (Lane | null)[] = []
  let counter = 0

  const newColor = (): number => {
    for (let step = 0; step < GRAPH_COLORS; step++) {
      const slot = (counter + step) % GRAPH_COLORS
      if (!lanes.some((lane) => lane?.color === slot)) {
        counter = slot + 1
        return slot
      }
    }
    return counter++ % GRAPH_COLORS
  }
  const freeLane = (): number => {
    const index = lanes.indexOf(null)
    return index < 0 ? lanes.length : index
  }

  return commits.map((commit) => {
    // Several lanes can wait for the same commit; they all end on its row.
    const hits = lanes.flatMap((lane, index) => (lane?.sha === commit.sha ? [index] : []))
    const column = hits[0] ?? freeLane()
    const color = hits.length > 0 ? lanes[column]!.color : newColor()
    lanes[column] = { sha: commit.sha, color }
    const converging = hits.slice(1)

    const cells = new Map<number, Cell>()
    const links: { to: number; color: number }[] = []
    lanes.forEach((lane, index) => {
      if (!lane || index === column) return
      if (converging.includes(index)) {
        cells.set(index, { char: "╯", color: lane.color })
        links.push({ to: index, color: lane.color })
      } else {
        cells.set(index, { char: "│", color: lane.color })
      }
    })
    cells.set(column, { char: commit.parents.length > 1 ? "◉" : "●", color })

    const [first, ...merged] = commit.parents
    for (const parent of merged) {
      const existing = lanes.findIndex((lane, index) => index !== column && lane?.sha === parent)
      if (existing >= 0) {
        const lane = lanes[existing]!
        cells.set(existing, { char: existing > column ? "┤" : "├", color: lane.color })
        links.push({ to: existing, color: lane.color })
      } else {
        const index = freeLane()
        const lane = { sha: parent, color: newColor() }
        lanes[index] = lane
        cells.set(index, { char: index > column ? "╮" : "╭", color: lane.color })
        links.push({ to: index, color: lane.color })
      }
    }

    const size = 2 * (Math.max(...cells.keys()) + 1)
    const chars = new Array<string>(size).fill(" ")
    const colors = new Array<number>(size).fill(-1)
    for (const [index, cell] of cells) {
      chars[2 * index] = cell.char
      colors[2 * index] = cell.color
    }
    // Lanes that end here are drawn last, so where two curves share a cell the ending branch keeps its color.
    for (const link of [...links].reverse()) {
      const from = Math.min(column, link.to)
      const to = Math.max(column, link.to)
      for (let at = 2 * from + 1; at < 2 * to; at++) {
        const char = chars[at]!
        if (at % 2 === 1 || char === " " || char === "─") {
          chars[at] = "─"
          colors[at] = link.color
        } else if (CROSSING[char]) {
          chars[at] = CROSSING[char]!
        }
      }
    }

    lanes[column] = first === undefined ? null : { sha: first, color }
    for (const index of converging) lanes[index] = null
    while (lanes.length > 0 && lanes[lanes.length - 1] === null) lanes.pop()

    const text = chars.join("").trimEnd()
    return { text, colors: colors.slice(0, text.length) }
  })
}
