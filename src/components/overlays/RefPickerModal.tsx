import type { DiffSource, GitRefItem } from "../../git/types"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import { PickerModal } from "./PickerModal"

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
    (item) => item.label.toLowerCase().includes(q) || item.detail.toLowerCase().includes(q),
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
  onHoverIndex: (index: number) => void
  onClose: () => void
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
  onHoverIndex,
  onClose,
}: RefPickerModalProps) {
  return (
    <PickerModal
      title="Compare Branch / Commit"
      hint="[Enter] Select  [Esc] Close"
      theme={theme}
      termWidth={termWidth}
      termHeight={termHeight}
      minWidth={40}
      maxWidth={72}
      maxHeight={Math.min(20, Math.max(10, termHeight - 4))}
      search={{
        value: query,
        placeholder: "filter branches or commits...",
        onChange: onQueryChange,
      }}
      groups={[{ items: options }]}
      idOf={(opt) => opt.id}
      rowIdPrefix="ref:"
      selectedIndex={selectedIndex}
      onHoverIndex={onHoverIndex}
      onSelect={onSelectOption}
      onClose={onClose}
      emptyText={loading ? "Loading branches and commits…" : "No matching refs"}
      renderRow={(opt, selected, width) => {
        const badge = opt.kind === "working" ? "WORK" : opt.kind === "branch" ? "BR" : "SHA"
        const detailWidth = Math.max(10, Math.floor(width * 0.34))
        return (
          <>
            <text selectable={false}>
              <span fg={selected ? theme.backgroundPanel : theme.textMuted}>
                {`[${badge.padEnd(4)}] `}
              </span>
              <span fg={selected ? theme.backgroundPanel : theme.text}>
                {truncateMiddle(opt.label, Math.floor(width * 0.52))}
              </span>
            </text>
            <text selectable={false} fg={selected ? theme.backgroundPanel : theme.textMuted}>
              {truncateMiddle(opt.detail, detailWidth).padStart(detailWidth)}
            </text>
          </>
        )
      }}
    />
  )
}
