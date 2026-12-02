import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import { PickerModal, type PickerGroup } from "./PickerModal"

export type CommandSection = "Navigation" | "Source Control" | "Merge Conflicts" | "View & Theme"

export type CommandId =
  | "nav-down"
  | "nav-up"
  | "focus-pane"
  | "hunk-next"
  | "hunk-prev"
  | "scroll-half-down"
  | "scroll-half-up"
  | "scroll-top"
  | "scroll-bottom"
  | "stage-toggle"
  | "stage-all"
  | "unstage-all"
  | "discard"
  | "chunk-menu"
  | "undo-chunk"
  | "focus-commit"
  | "commit-graph"
  | "toggle-commit-graph-layout"
  | "toggle-stash-layout"
  | "compare-ref"
  | "switch-repo"
  | "filter-files"
  | "refresh"
  | "open-editor"
  | "reveal-file"
  | "conflict-accept-current"
  | "conflict-accept-incoming"
  | "conflict-accept-both"
  | "conflict-accept-all-current"
  | "conflict-accept-all-incoming"
  | "conflict-toggle-view"
  | "toggle-view"
  | "toggle-wrap"
  | "toggle-tree"
  | "toggle-sidebar"
  | "theme-picker"
  | "toggle-theme-mode"
  | "toggle-icons"
  | "stashes"
  | "quit-stash-mode"
  | "quit"

export interface CommandItem {
  id: CommandId
  section: CommandSection
  label: string
  shortcut: string
}

export const COMMAND_ITEMS: readonly CommandItem[] = [
  { id: "nav-down", section: "Navigation", label: "Move selection or scroll down", shortcut: "j / Down" },
  { id: "nav-up", section: "Navigation", label: "Move selection or scroll up", shortcut: "k / Up" },
  { id: "focus-pane", section: "Navigation", label: "Switch focus between Sidebar, Graph, Stashes, and Diff", shortcut: "Tab" },
  { id: "hunk-next", section: "Navigation", label: "Jump to next diff hunk", shortcut: "] / n" },
  { id: "hunk-prev", section: "Navigation", label: "Jump to previous diff hunk", shortcut: "[ / N" },
  { id: "scroll-half-down", section: "Navigation", label: "Scroll half page down in diff", shortcut: "Ctrl+d" },
  { id: "scroll-half-up", section: "Navigation", label: "Scroll half page up in diff", shortcut: "Ctrl+u" },
  { id: "scroll-top", section: "Navigation", label: "Jump to top of diff", shortcut: "g" },
  { id: "scroll-bottom", section: "Navigation", label: "Jump to bottom of diff", shortcut: "G" },
  { id: "stage-toggle", section: "Source Control", label: "Stage or unstage selected file", shortcut: "s / Space" },
  { id: "stage-all", section: "Source Control", label: "Stage all changes", shortcut: "S" },
  { id: "unstage-all", section: "Source Control", label: "Unstage all changes", shortcut: "U" },
  { id: "discard", section: "Source Control", label: "Discard unstaged edits or delete untracked", shortcut: "x / d" },
  { id: "chunk-menu", section: "Source Control", label: "Open chunk stage / unstage / revert menu", shortcut: "m" },
  { id: "undo-chunk", section: "Source Control", label: "Undo last chunk stage or unstage", shortcut: "Cmd+z / Ctrl+z" },
  { id: "focus-commit", section: "Source Control", label: "Focus commit message box", shortcut: "C" },
  { id: "compare-ref", section: "Source Control", label: "Compare working tree, branch, or commit", shortcut: "c" },
  { id: "commit-graph", section: "Source Control", label: "Open or close Commit Graph", shortcut: "Ctrl+G" },
  { id: "stashes", section: "Source Control", label: "Open or close stashes", shortcut: "z" },
  { id: "quit-stash-mode", section: "Source Control", label: "Return to Working Tree from stash or comparison", shortcut: "q (stash / compare)" },
  { id: "switch-repo", section: "Source Control", label: "Switch repository or submodule", shortcut: "R" },
  { id: "filter-files", section: "Source Control", label: "Filter files by path", shortcut: "/" },
  { id: "refresh", section: "Source Control", label: "Refresh git status and patch", shortcut: "r" },
  { id: "open-editor", section: "Source Control", label: "Open active file in $EDITOR", shortcut: "e" },
  { id: "reveal-file", section: "Source Control", label: "Reveal active file in Finder / File Manager", shortcut: "f" },
  { id: "conflict-accept-current", section: "Merge Conflicts", label: "Accept Current (HEAD) change in active conflict", shortcut: "1" },
  { id: "conflict-accept-incoming", section: "Merge Conflicts", label: "Accept Incoming change in active conflict", shortcut: "2" },
  { id: "conflict-accept-both", section: "Merge Conflicts", label: "Accept Both changes in active conflict", shortcut: "3" },
  { id: "conflict-accept-all-current", section: "Merge Conflicts", label: "Accept All Current changes in conflicted file", shortcut: "All Current" },
  { id: "conflict-accept-all-incoming", section: "Merge Conflicts", label: "Accept All Incoming changes in conflicted file", shortcut: "All Incoming" },
  { id: "conflict-toggle-view", section: "Merge Conflicts", label: "Toggle inline CodeLens / 3-way merge editor", shortcut: "v" },
  { id: "toggle-view", section: "View & Theme", label: "Toggle split / unified diff view", shortcut: "v" },
  { id: "toggle-wrap", section: "View & Theme", label: "Toggle line wrap (none / char)", shortcut: "w" },
  { id: "toggle-tree", section: "View & Theme", label: "Toggle sidebar tree / list mode", shortcut: "T" },
  { id: "toggle-sidebar", section: "View & Theme", label: "Toggle sidebar visibility", shortcut: "b" },
  { id: "toggle-commit-graph-layout", section: "View & Theme", label: "Toggle commit graph layout (sidebar / modal)", shortcut: "" },
  { id: "toggle-stash-layout", section: "View & Theme", label: "Toggle stash layout (sidebar / modal)", shortcut: "" },
  { id: "theme-picker", section: "View & Theme", label: "Open theme picker (34 themes)", shortcut: "p" },
  { id: "toggle-theme-mode", section: "View & Theme", label: "Toggle dark / light theme mode", shortcut: "t" },
  { id: "toggle-icons", section: "View & Theme", label: "Toggle Nerd Font / Unicode fallback icons", shortcut: "i" },
  { id: "quit", section: "View & Theme", label: "Quit Gitty", shortcut: "q" },
]

export function filterCommands(query: string, supportsNerdFonts = true): CommandItem[] {
  const available = supportsNerdFonts
    ? COMMAND_ITEMS
    : COMMAND_ITEMS.filter((item) => item.id !== "toggle-icons")
  const q = query.trim().toLowerCase()
  if (!q) return [...available]
  return available.filter(
    (item) =>
      item.label.toLowerCase().includes(q) ||
      item.shortcut.toLowerCase().includes(q) ||
      item.section.toLowerCase().includes(q),
  )
}

function groupCommands(commands: readonly CommandItem[]): PickerGroup<CommandItem>[] {
  const groups: PickerGroup<CommandItem>[] = []
  for (const item of commands) {
    const last = groups[groups.length - 1]
    if (last && last.title === item.section) {
      ;(last.items as CommandItem[]).push(item)
    } else {
      groups.push({ title: item.section, items: [item] })
    }
  }
  return groups
}

export interface CommandPaletteModalProps {
  commands: readonly CommandItem[]
  selectedIndex: number
  query: string
  termWidth: number
  termHeight: number
  theme: Theme
  onQueryChange: (q: string) => void
  onHoverIndex: (index: number) => void
  onSelectCommand: (command: CommandItem) => void
  onClose: () => void
}

export function CommandPaletteModal({
  commands,
  selectedIndex,
  query,
  termWidth,
  termHeight,
  theme,
  onQueryChange,
  onHoverIndex,
  onSelectCommand,
  onClose,
}: CommandPaletteModalProps) {
  return (
    <PickerModal
      title="Commands"
      hint={
        <text
          selectable={false}
          fg={theme.textMuted}
          onMouseDown={(event) => {
            event.stopPropagation()
            onClose()
          }}
        >
          esc
        </text>
      }
      theme={theme}
      termWidth={termWidth}
      termHeight={termHeight}
      minWidth={44}
      maxWidth={72}
      maxHeight={Math.min(26, Math.max(12, termHeight - 4))}
      search={{
        value: query,
        placeholder: "Search",
        onChange: onQueryChange,
        onSubmit: () => {
          const chosen = commands[selectedIndex]
          if (chosen) onSelectCommand(chosen)
        },
      }}
      groups={groupCommands(commands)}
      idOf={(item) => item.id}
      rowIdPrefix="cmd:"
      selectedIndex={selectedIndex}
      onHoverIndex={onHoverIndex}
      onSelect={onSelectCommand}
      onClose={onClose}
      emptyText="No matching commands"
      renderRow={(item, selected, width) => (
        <>
          <text selectable={false} fg={selected ? theme.backgroundPanel : theme.text}>
            {truncateMiddle(item.label, Math.max(18, width - item.shortcut.length - 2))}
          </text>
          <text selectable={false} fg={selected ? theme.backgroundPanel : theme.textMuted}>{item.shortcut}</text>
        </>
      )}
    />
  )
}
