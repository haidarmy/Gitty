import type { FileSection, GitFileEntry } from "../git/types"

export type RowActionId = "discard" | "stage" | "unstage" | "stash"

export interface RowAction {
  id: RowActionId
  glyph: string
  label: string
}

const STASH: RowAction = { id: "stash", glyph: "⤓", label: "Stash" }
const DISCARD: RowAction = { id: "discard", glyph: "↺", label: "Discard" }
const STAGE: RowAction = { id: "stage", glyph: "+", label: "Stage" }
const UNSTAGE: RowAction = { id: "unstage", glyph: "−", label: "Unstage" }

/** Inline actions shown on a hovered or selected file row. */
export function fileRowActions(entry: Pick<GitFileEntry, "section">): readonly RowAction[] {
  if (entry.section === "staged") return [UNSTAGE]
  if (entry.section === "conflicts") return [STAGE]
  return [DISCARD, STAGE]
}

/** Inline actions shown on a hovered or selected section header. */
export function sectionRowActions(section: FileSection): readonly RowAction[] {
  if (section === "staged") return [STASH, UNSTAGE]
  if (section === "conflicts") return []
  return [STASH, DISCARD, STAGE]
}
