import type { WorkspaceRepo } from "../../git/types"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import { PickerModal } from "./PickerModal"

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
  onHoverIndex: (index: number) => void
  onClose: () => void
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
  onHoverIndex,
  onClose,
}: RepoPickerModalProps) {
  return (
    <PickerModal
      title={
        <>
          Switch Repository / Submodule ({repos.length})
          {loading ? <span fg={theme.textMuted}> syncing…</span> : null}
        </>
      }
      hint="[Enter] Switch  [Esc] Close"
      theme={theme}
      termWidth={termWidth}
      termHeight={termHeight}
      minWidth={40}
      maxWidth={72}
      maxHeight={Math.min(18, Math.max(10, termHeight - 4))}
      search={{
        value: query,
        placeholder: "filter repositories and submodules...",
        onChange: onQueryChange,
      }}
      groups={[{ items: repos }]}
      idOf={(item) => item.repo.root}
      rowIdPrefix="repo:"
      selectedIndex={selectedIndex}
      onHoverIndex={onHoverIndex}
      onSelect={onSelectRepo}
      onClose={onClose}
      emptyText={loading ? "Discovering submodules…" : "No matching repositories"}
      renderRow={(item, selected, width) => {
        const isActive = item.repo.root === activeRoot
        const badge = item.kind === "root" ? "ROOT" : "SUB"
        const fg = selected ? theme.backgroundPanel : theme.text
        const muted = selected ? theme.backgroundPanel : theme.textMuted
        const branch = truncateMiddle(`⎇ ${item.repo.branch}`, 16).padEnd(16)
        const status = truncateMiddle(
          item.changedCount > 0 ? `● ${item.changedCount} changed` : "clean",
          12,
        ).padStart(12)
        const labelWidth = Math.max(8, width - 7 - 28 - (isActive ? 9 : 0))
        return (
          <>
            <text selectable={false}>
              <span fg={selected ? theme.backgroundPanel : theme.borderSubtle}>
                {`[${badge.padEnd(4)}] `}
              </span>
              <b fg={fg}>{truncateMiddle(item.label, labelWidth)}</b>
              {isActive ? <span fg={muted}> (active)</span> : null}
            </text>
            <text selectable={false}>
              <span fg={muted}>{branch}</span>
              <span fg={item.changedCount > 0 ? (selected ? theme.backgroundPanel : theme.warning) : muted}>
                {status}
              </span>
            </text>
          </>
        )
      }}
    />
  )
}
