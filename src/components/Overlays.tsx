import { type ScrollBoxRenderable } from "@opentui/core"
import { basename } from "node:path"
import { useEffect, useRef } from "react"
import type { DiffSource, GitFileEntry, GitRefItem, WorkspaceRepo } from "../git"
import { getTheme, type Theme, type ThemeMode } from "../theme"
import { truncateMiddle, type DiffChunk } from "../tree"

export type FileContextMenuActionId = "stage" | "unstage" | "discard"

export interface ContextMenuItem<T extends string = FileContextMenuActionId> {
  id: T
  label: string
  shortcut: string
  danger: boolean
}

export function getFileContextMenuItems(entry: GitFileEntry): ContextMenuItem[] {
  if (entry.section === "staged") {
    return [{ id: "unstage", label: "Unstage Changes", shortcut: "s", danger: false }]
  }
  return [
    {
      id: "stage",
      label: entry.section === "untracked" ? "Stage File" : "Stage Changes",
      shortcut: "s",
      danger: false,
    },
    {
      id: "discard",
      label: entry.section === "untracked" ? "Delete File..." : "Discard Changes...",
      shortcut: "x",
      danger: true,
    },
  ]
}

export function getChunkContextMenuItems(entry: GitFileEntry): ContextMenuItem[] {
  if (entry.section === "staged") {
    return [{ id: "unstage", label: "Unstage Chunk", shortcut: "s", danger: false }]
  }
  return [
    {
      id: "stage",
      label: entry.section === "untracked" ? "Stage File" : "Stage Chunk",
      shortcut: "s",
      danger: false,
    },
    {
      id: "discard",
      label: entry.section === "untracked" ? "Delete File..." : "Revert Chunk...",
      shortcut: "x",
      danger: true,
    },
  ]
}

interface ContextMenuBoxProps {
  title: string
  items: readonly ContextMenuItem[]
  x: number
  y: number
  selectedIndex: number
  termWidth: number
  termHeight: number
  theme: Theme
  onHoverIndex: (index: number) => void
  onSelectAction: (action: FileContextMenuActionId) => void
  onClose: () => void
}

function ContextMenuBox({
  title,
  items,
  x,
  y,
  selectedIndex,
  termWidth,
  termHeight,
  theme,
  onHoverIndex,
  onSelectAction,
  onClose,
}: ContextMenuBoxProps) {
  const menuWidth = Math.min(36, Math.max(26, termWidth - 2))
  const menuHeight = items.length + 4
  const left = Math.max(0, Math.min(x, termWidth - menuWidth))
  const top = Math.max(0, Math.min(y, termHeight - menuHeight))
  const clippedTitle = truncateMiddle(title, menuWidth - 4)

  return (
    <>
      <box
        position="absolute"
        left={0}
        top={0}
        width={termWidth}
        height={termHeight}
        zIndex={19}
        onMouseDown={onClose}
      />
      <box
        position="absolute"
        left={left}
        top={top}
        width={menuWidth}
        height={menuHeight}
        zIndex={20}
        border={true}
        borderStyle="rounded"
        borderColor={theme.borderSubtle}
        backgroundColor={theme.backgroundPanel}
        flexDirection="column"
      >
        <box
          height={1}
          flexShrink={0}
          paddingLeft={1}
          paddingRight={1}
          backgroundColor={theme.backgroundElement}
        >
          <text fg={theme.textMuted}>
            <b>{clippedTitle}</b>
          </text>
        </box>
        <box height={1} flexShrink={0} backgroundColor={theme.backgroundPanel} />
        <box flexDirection="column" gap={0}>
          {items.map((item, idx) => {
            const selected = idx === selectedIndex
            const fg = item.danger ? theme.error : selected ? theme.primary : theme.text
            return (
              <box
                key={item.id}
                height={1}
                flexShrink={0}
                paddingLeft={1}
                paddingRight={1}
                flexDirection="row"
                justifyContent="space-between"
                backgroundColor={selected ? theme.backgroundActive : theme.backgroundPanel}
                onMouseOver={() => {
                  if (selectedIndex !== idx) onHoverIndex(idx)
                }}
                onMouseMove={() => {
                  if (selectedIndex !== idx) onHoverIndex(idx)
                }}
                onMouseDown={(event) => {
                  event.stopPropagation()
                  onSelectAction(item.id)
                }}
              >
                <text fg={fg}>{selected ? `▸ ${item.label}` : `  ${item.label}`}</text>
                <text fg={theme.textMuted}>[{item.shortcut}]</text>
              </box>
            )
          })}
        </box>
      </box>
    </>
  )
}

export interface FileContextMenuProps {
  entry: GitFileEntry
  x: number
  y: number
  selectedIndex: number
  termWidth: number
  termHeight: number
  theme: Theme
  onHoverIndex: (index: number) => void
  onSelectAction: (action: FileContextMenuActionId) => void
  onClose: () => void
}

export function FileContextMenu({ entry, ...rest }: FileContextMenuProps) {
  return (
    <ContextMenuBox
      title={basename(entry.path)}
      items={getFileContextMenuItems(entry)}
      {...rest}
    />
  )
}

export interface ChunkContextMenuProps {
  entry: GitFileEntry
  chunk: DiffChunk
  totalChunks: number
  x: number
  y: number
  selectedIndex: number
  termWidth: number
  termHeight: number
  theme: Theme
  onHoverIndex: (index: number) => void
  onSelectAction: (action: FileContextMenuActionId) => void
  onClose: () => void
}

export function ChunkContextMenu({
  entry,
  chunk,
  totalChunks,
  ...rest
}: ChunkContextMenuProps) {
  const title = `Chunk ${chunk.index + 1}/${totalChunks} (+${chunk.additions} -${chunk.deletions})`
  return (
    <ContextMenuBox
      title={title}
      items={getChunkContextMenuItems(entry)}
      {...rest}
    />
  )
}

export interface DiscardConfirmModalProps {
  entry: GitFileEntry
  chunk?: DiffChunk
  termWidth: number
  termHeight: number
  theme: Theme
  onConfirm: () => void
  onCancel: () => void
}

export function DiscardConfirmModal({
  entry,
  chunk,
  termWidth,
  termHeight,
  theme,
  onConfirm,
  onCancel,
}: DiscardConfirmModalProps) {
  const modalWidth = Math.min(64, Math.max(36, termWidth - 6))
  const modalHeight = 7
  const left = Math.max(1, Math.floor((termWidth - modalWidth) / 2))
  const top = Math.max(1, Math.floor((termHeight - modalHeight) / 2))
  const isChunkRevert = chunk !== undefined && entry.section !== "untracked"
  const actionLabel = isChunkRevert
    ? `Revert chunk ${chunk.index + 1}`
    : entry.section === "untracked"
      ? "Delete untracked file"
      : "Discard unstaged changes"
  const targetText = isChunkRevert
    ? `${entry.path} (+${chunk.additions} -${chunk.deletions})`
    : entry.path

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
      borderColor={theme.error}
      backgroundColor={theme.backgroundPanel}
      paddingLeft={1}
      paddingRight={1}
      flexDirection="column"
      justifyContent="space-between"
    >
      <text fg={theme.error}>
        <b>{actionLabel}?</b>
      </text>
      <text fg={theme.text}>{truncateMiddle(targetText, modalWidth - 4)}</text>
      <text fg={theme.textMuted}>This operation cannot be undone.</text>
      <box flexDirection="row" gap={2}>
        <text fg={theme.error} onMouseDown={onConfirm}>
          <b>[y/Enter] Confirm</b>
        </text>
        <text fg={theme.textMuted} onMouseDown={onCancel}>
          [n/Esc] Cancel
        </text>
      </box>
    </box>
  )
}

export type RefPickerOption =
  | { id: "working"; label: string; detail: string; kind: "working"; source: DiffSource }
  | { id: string; label: string; detail: string; kind: "branch" | "commit"; source: DiffSource }

export function buildRefPickerOptions(refs: readonly GitRefItem[], query: string): RefPickerOption[] {
  const all: RefPickerOption[] = [
    {
      id: "working",
      label: "Working Tree (live)",
      detail: "Staged, unstaged, and untracked changes",
      kind: "working",
      source: { mode: "working" },
    },
    ...refs.map((r) => ({
      id: `${r.kind}:${r.ref}`,
      label: r.label,
      detail: r.detail,
      kind: r.kind,
      source: {
        mode: "ref" as const,
        ref: r.ref,
        range: r.range,
        label: r.kind === "branch" ? `${r.ref}...HEAD` : r.ref,
        kind: r.kind,
      },
    })),
  ]

  const q = query.trim().toLowerCase()
  if (!q) return all
  return all.filter(
    (item) =>
      item.label.toLowerCase().includes(q) || item.detail.toLowerCase().includes(q),
  )
}

export interface RefPickerModalProps {
  options: readonly RefPickerOption[]
  selectedIndex: number
  query: string
  loading: boolean
  termWidth: number
  termHeight: number
  theme: Theme
  onQueryChange: (q: string) => void
  onSelectOption: (option: RefPickerOption) => void
}

export function RefPickerModal({
  options,
  selectedIndex,
  query,
  loading,
  termWidth,
  termHeight,
  theme,
  onQueryChange,
  onSelectOption,
}: RefPickerModalProps) {
  const modalWidth = Math.min(72, Math.max(40, termWidth - 4))
  const modalHeight = Math.min(20, Math.max(10, termHeight - 4))
  const left = Math.max(1, Math.floor((termWidth - modalWidth) / 2))
  const top = Math.max(1, Math.floor((termHeight - modalHeight) / 2))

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
      borderColor={theme.borderActive}
      backgroundColor={theme.backgroundPanel}
      flexDirection="column"
    >
      <box
        height={1}
        flexShrink={0}
        paddingLeft={1}
        paddingRight={1}
        flexDirection="row"
        justifyContent="space-between"
        backgroundColor={theme.backgroundElement}
      >
        <text fg={theme.primary}>
          <b>Compare Branch / Commit</b>
        </text>
        <text fg={theme.textMuted}>[Enter] Select  [Esc] Close</text>
      </box>

      <box
        height={1}
        flexShrink={0}
        paddingLeft={1}
        paddingRight={1}
        flexDirection="row"
        backgroundColor={theme.backgroundPanel}
      >
        <text fg={theme.primary}>&gt; </text>
        <input
          value={query}
          placeholder="filter branches or commits..."
          focused={true}
          onInput={onQueryChange}
          onSubmit={() => {
            const opt = options[selectedIndex]
            if (opt) onSelectOption(opt)
          }}
          backgroundColor={theme.backgroundPanel}
          focusedBackgroundColor={theme.backgroundElement}
          textColor={theme.text}
          cursorColor={theme.primary}
          flexGrow={1}
        />
      </box>

      <scrollbox flexGrow={1} minHeight={0} scrollY>
        {loading ? (
          <box padding={1}>
            <text fg={theme.textMuted}>Loading branches and commits…</text>
          </box>
        ) : options.length === 0 ? (
          <box padding={1}>
            <text fg={theme.textMuted}>No matching refs</text>
          </box>
        ) : (
          options.map((opt, idx) => {
            const selected = idx === selectedIndex
            const badge =
              opt.kind === "working" ? "WORK" : opt.kind === "branch" ? "BR" : "SHA"
            const badgeColor =
              opt.kind === "working"
                ? theme.success
                : opt.kind === "branch"
                  ? theme.secondary
                  : theme.accent
            return (
              <box
                key={opt.id}
                height={1}
                flexShrink={0}
                flexDirection="row"
                justifyContent="space-between"
                paddingLeft={1}
                paddingRight={1}
                backgroundColor={selected ? theme.backgroundActive : theme.backgroundPanel}
                onMouseDown={() => onSelectOption(opt)}
              >
                <text>
                  <span fg={badgeColor}>[{badge}] </span>
                  <span fg={selected ? theme.primary : theme.text}>
                    {truncateMiddle(opt.label, Math.floor(modalWidth * 0.52))}
                  </span>
                </text>
                <text fg={theme.textMuted}>
                  {truncateMiddle(opt.detail, Math.floor(modalWidth * 0.34))}
                </text>
              </box>
            )
          })
        )}
      </scrollbox>
    </box>
  )
}

export function filterWorkspaceRepos(
  repos: readonly WorkspaceRepo[],
  query: string,
): WorkspaceRepo[] {
  const q = query.trim().toLowerCase()
  if (!q) return [...repos]
  return repos.filter(
    (item) =>
      item.label.toLowerCase().includes(q) ||
      item.repo.branch.toLowerCase().includes(q) ||
      item.kind.toLowerCase().includes(q),
  )
}

export interface RepoPickerModalProps {
  repos: readonly WorkspaceRepo[]
  activeRoot: string
  selectedIndex: number
  query: string
  loading: boolean
  termWidth: number
  termHeight: number
  theme: Theme
  onQueryChange: (q: string) => void
  onSelectRepo: (item: WorkspaceRepo) => void
}

export function RepoPickerModal({
  repos,
  activeRoot,
  selectedIndex,
  query,
  loading,
  termWidth,
  termHeight,
  theme,
  onQueryChange,
  onSelectRepo,
}: RepoPickerModalProps) {
  const modalWidth = Math.min(72, Math.max(40, termWidth - 4))
  const modalHeight = Math.min(18, Math.max(10, termHeight - 4))
  const left = Math.max(1, Math.floor((termWidth - modalWidth) / 2))
  const top = Math.max(1, Math.floor((termHeight - modalHeight) / 2))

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
      borderColor={theme.borderActive}
      backgroundColor={theme.backgroundPanel}
      flexDirection="column"
    >
      <box
        height={1}
        flexShrink={0}
        paddingLeft={1}
        paddingRight={1}
        flexDirection="row"
        justifyContent="space-between"
        backgroundColor={theme.backgroundElement}
      >
        <text fg={theme.primary}>
          <b>Switch Repository / Submodule ({repos.length})</b>
          {loading ? <span fg={theme.textMuted}> syncing…</span> : null}
        </text>
        <text fg={theme.textMuted}>[Enter] Switch  [Esc] Close</text>
      </box>

      <box
        height={1}
        flexShrink={0}
        paddingLeft={1}
        paddingRight={1}
        flexDirection="row"
        backgroundColor={theme.backgroundPanel}
      >
        <text fg={theme.primary}>&gt; </text>
        <input
          value={query}
          placeholder="filter repositories and submodules..."
          focused={true}
          onInput={onQueryChange}
          onSubmit={() => {
            const chosen = repos[selectedIndex]
            if (chosen) onSelectRepo(chosen)
          }}
          backgroundColor={theme.backgroundPanel}
          focusedBackgroundColor={theme.backgroundElement}
          textColor={theme.text}
          cursorColor={theme.primary}
          flexGrow={1}
        />
      </box>

      <scrollbox flexGrow={1} minHeight={0} scrollY>
        {repos.length === 0 ? (
          <box padding={1}>
            <text fg={theme.textMuted}>
              {loading ? "Discovering submodules…" : "No matching repositories"}
            </text>
          </box>
        ) : (
          repos.map((item, idx) => {
            const selected = idx === selectedIndex
            const isActive = item.repo.root === activeRoot
            const badge = item.kind === "root" ? "ROOT" : "SUB"
            const badgeColor = item.kind === "root" ? theme.primary : theme.accent
            return (
              <box
                key={item.repo.root}
                height={1}
                flexShrink={0}
                flexDirection="row"
                justifyContent="space-between"
                paddingLeft={1}
                paddingRight={1}
                backgroundColor={selected ? theme.backgroundActive : theme.backgroundPanel}
                onMouseDown={() => onSelectRepo(item)}
              >
                <text>
                  <span fg={selected ? theme.primary : theme.textMuted}>
                    {selected ? "▸ " : "  "}
                  </span>
                  <span fg={badgeColor}>[{badge}] </span>
                  <b fg={selected ? theme.primary : theme.text}>
                    {truncateMiddle(item.label, Math.floor(modalWidth * 0.44))}
                  </b>
                  {isActive ? <span fg={theme.textMuted}> (active)</span> : null}
                </text>
                <text>
                  <span fg={theme.secondary}>⎇ {item.repo.branch} </span>
                  <span fg={item.changedCount > 0 ? theme.warning : theme.textMuted}>
                    {item.changedCount > 0 ? `● ${item.changedCount} changed` : "clean"}
                  </span>
                </text>
              </box>
            )
          })
        )}
      </scrollbox>
    </box>
  )
}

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

export interface ThemePickerModalProps {
  themes: readonly string[]
  selectedIndex: number
  activeThemeName: string
  themeMode: ThemeMode
  query: string
  termWidth: number
  termHeight: number
  theme: Theme
  onQueryChange: (q: string) => void
  onSelectTheme: (name: string) => void
}

export function ThemePickerModal({
  themes,
  selectedIndex,
  activeThemeName,
  themeMode,
  query,
  termWidth,
  termHeight,
  theme,
  onQueryChange,
  onSelectTheme,
}: ThemePickerModalProps) {
  const scrollRef = useRef<ScrollBoxRenderable | null>(null)
  const selectedName = themes[selectedIndex]

  useEffect(() => {
    if (selectedName && scrollRef.current) {
      scrollRef.current.scrollChildIntoView(`theme-opt:${selectedName}`)
    }
  }, [selectedName, themes.length])

  const modalWidth = Math.min(60, Math.max(38, termWidth - 4))
  const modalHeight = Math.min(22, Math.max(10, termHeight - 4))
  const left = Math.max(1, Math.floor((termWidth - modalWidth) / 2))
  const top = Math.max(1, Math.floor((termHeight - modalHeight) / 2))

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
      borderColor={theme.primary}
      backgroundColor={theme.backgroundPanel}
      flexDirection="column"
    >
      <box
        height={1}
        flexShrink={0}
        paddingLeft={1}
        paddingRight={1}
        flexDirection="row"
        justifyContent="space-between"
        backgroundColor={theme.backgroundElement}
      >
        <text fg={theme.primary}>
          <b>Select Theme ({themes.length})</b>
        </text>
        <text fg={theme.textMuted}>[Enter] Apply  [Esc] Revert</text>
      </box>

      <box
        height={1}
        flexShrink={0}
        paddingLeft={1}
        paddingRight={1}
        flexDirection="row"
        backgroundColor={theme.backgroundPanel}
      >
        <text fg={theme.primary}>&gt; </text>
        <input
          value={query}
          placeholder="filter 34 themes (catppuccin, dracula, tokyonight...)"
          focused={true}
          onInput={onQueryChange}
          onSubmit={() => {
            const chosen = themes[selectedIndex]
            if (chosen) onSelectTheme(chosen)
          }}
          backgroundColor={theme.backgroundPanel}
          focusedBackgroundColor={theme.backgroundElement}
          textColor={theme.text}
          cursorColor={theme.primary}
          flexGrow={1}
        />
      </box>

      <scrollbox ref={scrollRef} flexGrow={1} minHeight={0} scrollY>
        {themes.length === 0 ? (
          <box padding={1}>
            <text fg={theme.textMuted}>No matching themes</text>
          </box>
        ) : (
          themes.map((name, idx) => {
            const selected = idx === selectedIndex
            const isSaved = name === activeThemeName
            const swatch = getTheme(name, themeMode)
            return (
              <box
                key={name}
                id={`theme-opt:${name}`}
                height={1}
                flexShrink={0}
                flexDirection="row"
                justifyContent="space-between"
                paddingLeft={1}
                paddingRight={1}
                backgroundColor={selected ? theme.backgroundActive : theme.backgroundPanel}
                onMouseDown={() => onSelectTheme(name)}
              >
                <text>
                  <span fg={selected ? theme.primary : theme.textMuted}>
                    {selected ? "▸ " : "  "}
                  </span>
                  <span fg={selected ? theme.primary : theme.text}>{name}</span>
                  {isSaved ? <span fg={theme.textMuted}> (current)</span> : null}
                </text>
                <text>
                  <span fg={swatch.primary}>●</span>{" "}
                  <span fg={swatch.secondary}>●</span>{" "}
                  <span fg={swatch.diffAdded}>●</span>{" "}
                  <span fg={swatch.diffRemoved}>●</span>
                </text>
              </box>
            )
          })
        )}
      </scrollbox>
    </box>
  )
}
