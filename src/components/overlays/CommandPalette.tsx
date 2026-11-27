import { type ScrollBoxRenderable } from "@opentui/core"
import { useEffect, useRef } from "react"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"

export type CommandSection = "Navigation" | "Source Control" | "View & Theme"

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
  | "compare-ref"
  | "switch-repo"
  | "filter-files"
  | "refresh"
  | "toggle-view"
  | "toggle-wrap"
  | "toggle-tree"
  | "toggle-sidebar"
  | "theme-picker"
  | "toggle-theme-mode"
  | "toggle-icons"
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
  { id: "focus-pane", section: "Navigation", label: "Switch focus between Sidebar and Diff", shortcut: "Tab" },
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
  { id: "switch-repo", section: "Source Control", label: "Switch repository or submodule", shortcut: "R" },
  { id: "filter-files", section: "Source Control", label: "Filter files by path", shortcut: "/" },
  { id: "refresh", section: "Source Control", label: "Refresh git status and patch", shortcut: "r" },
  { id: "toggle-view", section: "View & Theme", label: "Toggle split / unified diff view", shortcut: "v" },
  { id: "toggle-wrap", section: "View & Theme", label: "Toggle line wrap (none / char)", shortcut: "w" },
  { id: "toggle-tree", section: "View & Theme", label: "Toggle sidebar tree / list mode", shortcut: "T" },
  { id: "toggle-sidebar", section: "View & Theme", label: "Toggle sidebar visibility", shortcut: "b" },
  { id: "theme-picker", section: "View & Theme", label: "Open theme picker (34 themes)", shortcut: "p" },
  { id: "toggle-theme-mode", section: "View & Theme", label: "Toggle dark / light theme mode", shortcut: "t" },
  { id: "toggle-icons", section: "View & Theme", label: "Toggle Nerd Font / Unicode fallback icons", shortcut: "i" },
  { id: "quit", section: "View & Theme", label: "Quit Gitty", shortcut: "q" },
]

export function filterCommands(query: string): CommandItem[] {
  const q = query.trim().toLowerCase()
  if (!q) return [...COMMAND_ITEMS]
  return COMMAND_ITEMS.filter(
    (item) =>
      item.label.toLowerCase().includes(q) ||
      item.shortcut.toLowerCase().includes(q) ||
      item.section.toLowerCase().includes(q),
  )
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
  const scrollRef = useRef<ScrollBoxRenderable | null>(null)
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null)
  const lastHoveredIndexRef = useRef<number | null>(null)
  const ignoreHoverUntilRef = useRef(0)
  const fromHoverRef = useRef(false)
  const selectedCommand = commands[selectedIndex]

  useEffect(() => {
    if (fromHoverRef.current) {
      fromHoverRef.current = false
      return
    }
    ignoreHoverUntilRef.current = Date.now() + 250
    lastHoveredIndexRef.current = null
    if (!scrollRef.current) return
    if (selectedIndex === 0) {
      scrollRef.current.scrollTo(0)
    } else if (selectedCommand) {
      scrollRef.current.scrollChildIntoView(`cmd:${selectedCommand.id}`)
    }
  }, [selectedCommand, selectedIndex, commands.length])

  const modalWidth = Math.min(72, Math.max(44, termWidth - 4))
  const modalHeight = Math.min(26, Math.max(12, termHeight - 4))
  const left = Math.max(1, Math.floor((termWidth - modalWidth) / 2))
  const top = Math.max(1, Math.floor((termHeight - modalHeight) / 2))

  const grouped: Array<{ section: CommandSection; items: Array<{ item: CommandItem; flatIndex: number }> }> = []
  commands.forEach((item, flatIndex) => {
    const lastGroup = grouped[grouped.length - 1]
    if (!lastGroup || lastGroup.section !== item.section) {
      grouped.push({ section: item.section, items: [{ item, flatIndex }] })
    } else {
      lastGroup.items.push({ item, flatIndex })
    }
  })

  return (
    <box
      position="absolute"
      left={left}
      top={top}
      width={modalWidth}
      height={modalHeight}
      zIndex={20}
      border={true}
      borderStyle="rounded"
      borderColor={theme.border}
      backgroundColor={theme.backgroundPanel}
      paddingTop={1}
      paddingBottom={1}
      flexDirection="column"
      onMouseDown={(event) => event.stopPropagation()}
    >
      <box
        height={1}
        flexShrink={0}
        paddingLeft={2}
        paddingRight={2}
        flexDirection="row"
        justifyContent="space-between"
        backgroundColor={theme.backgroundPanel}
      >
        <text fg={theme.text}>
          <b>Commands</b>
        </text>
        <text
          fg={theme.textMuted}
          onMouseDown={(event) => {
            event.stopPropagation()
            onClose()
          }}
        >
          esc
        </text>
      </box>

      <box height={1} flexShrink={0} />

      <box
        height={1}
        flexShrink={0}
        paddingLeft={2}
        paddingRight={2}
        flexDirection="row"
        backgroundColor={theme.backgroundPanel}
      >
        <input
          value={query}
          placeholder="Search"
          focused={true}
          onInput={onQueryChange}
          onSubmit={() => {
            const chosen = commands[selectedIndex]
            if (chosen) onSelectCommand(chosen)
          }}
          backgroundColor={theme.backgroundPanel}
          focusedBackgroundColor={theme.backgroundPanel}
          textColor={theme.text}
          cursorColor={theme.primary}
          flexGrow={1}
        />
      </box>

      <box height={1} flexShrink={0} />

      <scrollbox ref={scrollRef} focusable={false} flexGrow={1} minHeight={0} scrollY>
        {commands.length === 0 ? (
          <box paddingLeft={2} paddingRight={2}>
            <text fg={theme.textMuted}>No matching commands</text>
          </box>
        ) : (
          grouped.map((group, groupIdx) => (
            <box
              key={group.section}
              flexDirection="column"
              flexShrink={0}
              marginTop={groupIdx > 0 ? 1 : 0}
            >
              <box height={1} flexShrink={0} paddingLeft={2} paddingRight={2}>
                <text fg={theme.secondary}>
                  <b>{group.section}</b>
                </text>
              </box>
              {group.items.map(({ item, flatIndex }) => {
                const selected = flatIndex === selectedIndex
                return (
                  <box
                    key={item.id}
                    id={`cmd:${item.id}`}
                    height={1}
                    flexShrink={0}
                    flexDirection="row"
                    justifyContent="space-between"
                    paddingLeft={2}
                    paddingRight={2}
                    backgroundColor={selected ? theme.primary : theme.backgroundPanel}
                    onMouseMove={(event) => {
                      const prev = lastPointerRef.current
                      if (prev && prev.x === event.x && prev.y === event.y) return
                      lastPointerRef.current = { x: event.x, y: event.y }
                      if (Date.now() < ignoreHoverUntilRef.current) return
                      if (lastHoveredIndexRef.current === flatIndex) return
                      lastHoveredIndexRef.current = flatIndex
                      if (selectedIndex !== flatIndex) {
                        fromHoverRef.current = true
                        onHoverIndex(flatIndex)
                      }
                    }}
                    onMouseDown={(event) => {
                      event.stopPropagation()
                      onSelectCommand(item)
                    }}
                  >
                    <text fg={selected ? theme.backgroundPanel : theme.text}>
                      {truncateMiddle(item.label, Math.max(18, modalWidth - item.shortcut.length - 8))}
                    </text>
                    <text fg={selected ? theme.backgroundPanel : theme.textMuted}>
                      {item.shortcut}
                    </text>
                  </box>
                )
              })}
            </box>
          ))
        )}
      </scrollbox>
    </box>
  )
}
