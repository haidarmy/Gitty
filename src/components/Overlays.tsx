import type { DiffSource, GitFileEntry, GitRefItem } from "../git"
import type { Theme } from "../theme"
import { truncateMiddle } from "../tree"

export interface DiscardConfirmModalProps {
  entry: GitFileEntry
  termWidth: number
  termHeight: number
  theme: Theme
  onConfirm: () => void
  onCancel: () => void
}

export function DiscardConfirmModal({
  entry,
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
  const actionLabel =
    entry.section === "untracked" ? "Delete untracked file" : "Discard unstaged changes"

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
      <text fg={theme.text}>{truncateMiddle(entry.path, modalWidth - 4)}</text>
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

export interface HelpModalProps {
  termWidth: number
  termHeight: number
  theme: Theme
  onClose: () => void
}

const HELP_ROWS: ReadonlyArray<readonly [string, string]> = [
  ["Navigation", ""],
  ["j / k, Down / Up", "Move file selection or scroll diff"],
  ["h / l, Left / Right", "Collapse/expand folder or switch pane"],
  ["Enter", "Toggle section/folder or focus diff"],
  ["Tab", "Switch focus between Sidebar and Diff"],
  ["] / [  (or n / N)", "Jump to next / previous diff hunk"],
  ["Ctrl+d / Ctrl+u", "Half-page scroll down / up in diff"],
  ["PageDown / PageUp", "Full-page scroll down / up in diff"],
  ["g / G", "Jump to top / bottom of diff"],
  ["Source Control", ""],
  ["s / Space", "Stage or unstage selected file"],
  ["S / U", "Stage all / Unstage all changes"],
  ["x / d", "Discard unstaged edits or delete untracked"],
  ["c", "Compare working tree, branch, or commit"],
  ["/", "Filter files by path"],
  ["r", "Refresh git status and patch"],
  ["View & Theme", ""],
  ["v", "Toggle split / unified diff view"],
  ["w", "Toggle line wrap (none / char)"],
  ["T (Shift+t)", "Toggle sidebar tree / list mode"],
  ["b", "Toggle sidebar visibility"],
  ["t", "Toggle OpenCode dark / light theme"],
  ["? / Esc / q", "Close help or quit Gitty"],
]

export function HelpModal({ termWidth, termHeight, theme, onClose }: HelpModalProps) {
  const modalWidth = Math.min(68, Math.max(40, termWidth - 4))
  const modalHeight = Math.min(HELP_ROWS.length + 4, Math.max(12, termHeight - 2))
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
          <b>Gitty Keyboard Shortcuts</b>
        </text>
        <text fg={theme.textMuted} onMouseDown={onClose}>
          [Esc/?] Close
        </text>
      </box>

      <scrollbox flexGrow={1} minHeight={0} scrollY paddingLeft={1} paddingRight={1}>
        {HELP_ROWS.map(([keyLabel, desc], idx) =>
          desc === "" ? (
            <box key={idx} height={1} flexShrink={0}>
              <text fg={theme.secondary}>
                <b>{keyLabel}</b>
              </text>
            </box>
          ) : (
            <box
              key={idx}
              height={1}
              flexShrink={0}
              flexDirection="row"
              justifyContent="space-between"
            >
              <text fg={theme.primary}>{keyLabel}</text>
              <text fg={theme.textMuted}>{desc}</text>
            </box>
          ),
        )}
      </scrollbox>
    </box>
  )
}
