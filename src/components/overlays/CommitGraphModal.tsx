import type { CommitGraphApi } from "../../hooks/useCommitGraph"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import { CommitGraphRow } from "../ui/CommitGraphRow"
import { LoadingLabel } from "../ui/LoadingLabel"
import { PickerModal } from "./PickerModal"

export interface CommitGraphModalProps {
  graph: CommitGraphApi
  nerdIcons: boolean
  termWidth: number
  termHeight: number
  theme: Theme
}

const PADDING_X = 2
const ACTION_HINT = "w compare  d checkout  p pick  h hash  m message  / search"

export function CommitGraphModal({ graph, nerdIcons, termWidth, termHeight, theme }: CommitGraphModalProps) {
  const { filtered, query } = graph
  const maxWidth = Math.max(1, termWidth - 2)
  const contentWidth = Math.max(1, Math.min(maxWidth, termWidth - 4) - PADDING_X * 2 - 2)

  return (
    <PickerModal
      title={
        <>
          Commit Graph
          <LoadingLabel active={graph.loading} nerdIcons={nerdIcons} theme={theme} />
        </>
      }
      hint="esc"
      footer={
        <text selectable={false} wrapMode="none" fg={theme.textMuted}>
          {truncateMiddle(graph.searchFocused ? "esc clear search" : ACTION_HINT, contentWidth)}
        </text>
      }
      theme={theme}
      termWidth={termWidth}
      termHeight={termHeight}
      minWidth={Math.min(44, maxWidth)}
      maxWidth={maxWidth}
      maxHeight={Math.max(6, termHeight - 4)}
      paddingX={PADDING_X}
      search={{
        value: query,
        onChange: graph.setQuery,
        placeholder: "Press / to search commits",
        focused: graph.searchFocused,
        onFocus: () => graph.setSearchFocused(true),
      }}
      groups={[{ items: filtered }]}
      rowJustifyContent="flex-start"
      idOf={(commit) => commit.sha}
      rowIdPrefix="commit-graph:"
      selectedIndex={Math.max(0, filtered.findIndex((commit) => commit.sha === graph.selectedSha))}
      onHoverIndex={(index) => {
        const commit = filtered[index]
        if (commit) graph.selectCommit(commit)
      }}
      onSelect={(commit) => {
        graph.selectCommit(commit)
        graph.viewSelected()
      }}
      onContextMenu={graph.openMenu}
      onClose={graph.closeGraph}
      onReachEnd={() => void graph.loadMore()}
      emptyText={
        graph.loading ? "Loading commit history…" : graph.commits.length === 0 ? "No commits yet" : "No matching commits"
      }
      renderRow={(commit, selected, width) => (
        <CommitGraphRow commit={commit} width={width} inverted={selected} flat={query.trim() !== ""} theme={theme} />
      )}
    />
  )
}
