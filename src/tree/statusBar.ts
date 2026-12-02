import { truncateEnd, truncateMiddle } from "./text"

export interface StatusHint {
  keyName: string
  label: string
}

export interface StatusBarInput {
  /** Columns available for the whole bar. */
  width: number
  repo: string
  branch: string
  /** Working/comparison/merge state. */
  state: string
  /** Width of text that must stay: conflict count, submodule tag, sync state, totals (with gaps). */
  fixedWidth: number
  hints: readonly StatusHint[]
  /** The state is a commit, stash or comparison name: it takes the room of the hints too. */
  stateIsHint?: boolean
}

export interface StatusBarFit {
  repo: string
  branch: string
  state: string
  /** Leading hints that fit. */
  hintCount: number
}

export const STATUS_GAP = 2
const MAX_NAME = 40
/** The state label (commit, stash, merge) keeps at least this much before the repo and hints take room. */
const MIN_STATE = 16
const MIN_NAME = 6

export function hintWidth(hint: StatusHint): number {
  return hint.keyName.length + hint.label.length + 1
}

/**
 * The state label gets all the room the repo, branch and hints leave (all of the right side when it
 * is a commit, stash or comparison name, which hides the hints), so a commit subject shows in
 * full when it fits. It always keeps a gap before the hints. Narrow bars lose the extra hints, then
 * the branch and repo; the state and the first hint (how to open the commands) always stay.
 */
export function fitStatusBar({ width, repo, branch, state, fixedWidth, hints, stateIsHint = false }: StatusBarInput): StatusBarFit {
  const stateMin = state ? Math.min(state.length, MIN_STATE) : 0
  const showHints = !(stateIsHint && state)
  const first = showHints && hints[0] ? hintWidth(hints[0]) + STATUS_GAP : 0
  let room = width - fixedWidth - first - (state ? stateMin + STATUS_GAP : 0)
  const take = (name: string): string => {
    const space = Math.min(MAX_NAME, room - STATUS_GAP)
    if (space < Math.min(MIN_NAME, name.length)) return ""
    const text = truncateMiddle(name, space)
    room -= text.length + STATUS_GAP
    return text
  }
  const repoText = take(repo)
  const branchText = take(branch)

  let hintCount = showHints && hints.length > 0 ? 1 : 0
  for (const hint of showHints ? hints.slice(1) : []) {
    const cost = hintWidth(hint) + STATUS_GAP
    if (cost > room) break
    room -= cost
    hintCount++
  }
  const stateText = state ? truncateEnd(state, Math.max(MIN_NAME, stateMin + Math.max(0, room))) : ""
  return {
    repo: repoText,
    branch: branchText,
    state: stateText,
    hintCount,
  }
}
