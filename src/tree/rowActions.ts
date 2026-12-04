import type { FileSection } from "../git/types"

export type RowActionId = "discard" | "stage" | "unstage" | "stash"

export interface RowAction {
  id: RowActionId
  glyph: string
  /** Shown in the bottom bar while the pointer is on the icon. */
  label: string
}

/** Inline actions on a section header. */
export function sectionRowActions(section: FileSection): readonly RowAction[] {
  if (section === "conflicts") return []
  if (section === "staged") {
    return [
      { id: "stash", glyph: "⤓", label: "Stash staged changes" },
      { id: "unstage", glyph: "−", label: "Unstage all changes  U" },
    ]
  }
  const untracked = section === "untracked"
  return [
    { id: "stash", glyph: "⤓", label: untracked ? "Stash untracked files" : "Stash changes" },
    { id: "discard", glyph: "↺", label: untracked ? "Delete all untracked files" : "Discard all changes" },
    { id: "stage", glyph: "+", label: untracked ? "Stage all untracked files" : "Stage all changes" },
  ]
}
