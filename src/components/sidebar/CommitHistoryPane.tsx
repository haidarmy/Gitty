import type { ScrollBoxRenderable } from "@opentui/core"
import { useEffect, useRef } from "react"
import type { GraphResizeApi } from "../../hooks/useGraphResize"
import type { CommitGraphApi } from "../../hooks/useCommitGraph"
import type { Theme } from "../../theme"
import { CommitGraphRow } from "../ui/CommitGraphRow"
import { useReachEnd } from "../ui/useReachEnd"
import { SidebarPanel } from "./SidebarPanel"

export interface CommitHistoryPaneProps {
  graph: CommitGraphApi
  resize: GraphResizeApi
  width: number
  focused: boolean
  theme: Theme
}

export function CommitHistoryPane({ graph, resize, width, focused, theme }: CommitHistoryPaneProps) {
  const scrollRef = useRef<ScrollBoxRenderable | null>(null)
  const rowWidth = Math.max(10, width - 2)
  const { selectedSha, filtered, query } = graph

  // Only a selection change scrolls: loading more rows must not pull the view back to the selection.
  useEffect(() => {
    if (selectedSha) scrollRef.current?.scrollChildIntoView(`history:${selectedSha}`)
  }, [selectedSha])

  useReachEnd(scrollRef, graph.historyOpen && graph.hasMore, () => void graph.loadMore())

  const emptyText =
    filtered.length > 0 ? null : graph.loading ? "Loading commit history…" : graph.commits.length === 0 ? "No commits yet" : "No matching commits"

  return (
    <SidebarPanel
      title="GRAPH"
      open={graph.historyOpen}
      loading={graph.loading}
      height={resize.height}
      resizing={resize.resizing}
      width={width}
      focused={focused}
      theme={theme}
      query={query}
      placeholder="search commits..."
      searchFocused={graph.searchFocused}
      onQueryChange={graph.setQuery}
      onSearchFocus={() => graph.setSearchFocused(true)}
      onToggle={graph.toggleCommitGraph}
      onFocus={graph.focusHistory}
      onResizeStart={resize.startResize}
      scrollRef={scrollRef}
      emptyText={emptyText}
      trailing={graph.hasMore && graph.loading ? <text selectable={false} fg={theme.textMuted}>{" Loading more…"}</text> : null}
    >
      {filtered.map((commit) => (
        <box
          key={commit.sha}
          id={`history:${commit.sha}`}
          height={1}
          flexShrink={0}
          paddingLeft={1}
          backgroundColor={
            commit.sha === selectedSha ? (focused ? theme.backgroundActive : theme.backgroundElement) : theme.backgroundPanel
          }
          onMouseDown={(event) => {
            event.stopPropagation()
            graph.focusHistory()
            if (event.button === 2) graph.openMenu(commit, event.x, event.y)
            else {
              graph.selectCommit(commit)
              graph.viewSelected()
            }
          }}
        >
          <CommitGraphRow commit={commit} width={rowWidth} inverted={false} flat={query.trim() !== ""} compact theme={theme} />
        </box>
      ))}
    </SidebarPanel>
  )
}
