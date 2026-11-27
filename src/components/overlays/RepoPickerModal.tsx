import type { WorkspaceRepo } from "../../git/types"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"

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
