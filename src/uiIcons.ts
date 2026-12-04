/**
 * Interface icons: plain Unicode by default, Nerd Font glyphs when Nerd icons are on. Codicons
 * (VS Code's own icons) for most, with a few from other sets where Codicons has no match.
 * Action data keeps its Unicode glyph; `actionIcon` swaps it at render.
 */
const NERD_FOR: Readonly<Record<string, string>> = {
  "+": "", // add
  "−": "", // remove
  "↺": "", // discard
  "✕": "", // trash
  "⤓": "", // git_stash
  "⤒": "", // git_stash_apply
  "⇡": "", // git_stash_pop
  "⧉": "", // copy
  "↗": "", // go_to_file
  "⌕": "", // root_folder_opened
  "⤳": "", // git_branch
  "⊕": "\u{f1042}", // md-fruit_cherries (Material Design)
  "⇄": "", // git_compare
  "✎": "", // rename
  "✓": "", // check
  "⇠": "", // arrow_left
  "⇢": "", // arrow_right
  "↵": "\uebea", // newline
}

/** The Nerd glyph for a Unicode action glyph when Nerd icons are on, else the glyph itself. */
export function actionIcon(glyph: string, nerdIcons: boolean): string {
  return nerdIcons ? (NERD_FOR[glyph] ?? glyph) : glyph
}

/** Sidebar header icons (Octicons) and the branch glyph (Powerline), shown only with Nerd icons on. */
const NERD_UI_ICONS = {
  staged: "\uf457", // oct-diff_added (Octicons)
  changes: "\uf459", // oct-diff_modified (Octicons)
  untracked: "\uf420", // oct-question (Octicons)
  conflicts: "\uf421", // oct-alert (Octicons)
  graph: "\uf464", // oct-history (Octicons)
  stashes: "\uf411", // oct-archive (Octicons)
  branch: "\ue0a0", // pl-branch (Powerline)
} as const

export type NerdUiIcon = keyof typeof NERD_UI_ICONS

/** "<icon> " before a label when Nerd icons are on, else nothing. */
export function labelIcon(icon: NerdUiIcon, nerdIcons: boolean): string {
  return nerdIcons ? `${NERD_UI_ICONS[icon]} ` : ""
}

/** Fira Code's six-frame spinner, shown before "loading…" when Nerd icons are on. */
export const SPINNER_FRAMES = ["\uee06", "\uee07", "\uee08", "\uee09", "\uee0a", "\uee0b"] as const
