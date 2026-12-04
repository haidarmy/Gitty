import type { ScrollBoxRenderable } from "@opentui/core"
import { useEffect, useRef } from "react"
import type { GraphResizeApi } from "../../hooks/useGraphResize"
import type { CommitGraphApi } from "../../hooks/useCommitGraph"
import type { Theme } from "../../theme"
import { continuingLanes, graphSpans } from "../../tree/commitGraph"
import type { GraphRow } from "../../tree/types"
import { CommitGraphRow, laneColor } from "../ui/CommitGraphRow"
import { TreeChildRow } from "../ui/TreeChildRow"
import { useReachEnd } from "../ui/useReachEnd"
import { SidebarPanel } from "./SidebarPanel"
import { labelIcon } from "../../uiIcons"

export interface CommitHistoryPaneProps {
  graph: CommitGraphApi
  resize: GraphResizeApi
  width: number
  focused: boolean
  nerdIcons: boolean
  theme: Theme
}

export function CommitHistoryPane({ graph, resize, width, focused, nerdIcons, theme }: CommitHistoryPaneProps) {
  const scrollRef = useRef<ScrollBoxRenderable | null>(null)
  const rowWidth = Math.max(10, width - 4)
  const { selectedRowId, filtered, rows, query } = graph
  const flat = query.trim() !== ""

  // Only a selection change scrolls: loading more rows must not pull the view back to the selection.
  useEffect(() => {
    if (selectedRowId) scrollRef.current?.scrollChildIntoView(`history:${selectedRowId}`)
  }, [selectedRowId])

  useReachEnd(scrollRef, graph.historyOpen && graph.hasMore, () => void graph.loadMore())

  const emptyText =
    filtered.length > 0 ? null : graph.loading ? "Loading commit history…" : graph.commits.length === 0 ? "No commits yet" : "No matching commits"

  return (
    <SidebarPanel
      title="Graph"
      icon={labelIcon("graph", nerdIcons)}
      nerdIcons={nerdIcons}
      open={graph.historyOpen}
      loading={graph.loading}
      height={resize.height}
      resizing={resize.resizing}
      width={width}
      focused={focused}
      theme={theme}
      query={query}
      placeholder="Search commits"
      searchFocused={graph.searchFocused}
      onQueryChange={graph.setQuery}
      onSearchFocus={() => graph.setSearchFocused(true)}
      onToggle={graph.toggleCommitGraph}
      onFocus={graph.focusHistory}
      onResizeStart={resize.startResize}
      scrollRef={scrollRef}
      emptyText={emptyText}
      trailing={graph.hasMore && graph.loading ? <text selectable={false} fg={theme.textMuted}>{"  Loading more…"}</text> : null}
    >
      {rows.map((row) => (
        <box
          key={row.id}
          id={`history:${row.id}`}
          height={1}
          flexShrink={0}
          flexDirection="row"
          justifyContent="space-between"
          paddingLeft={2}
          paddingRight={row.kind === "commit" ? 0 : 2}
          backgroundColor={
            row.id === selectedRowId ? (focused ? theme.backgroundActive : theme.backgroundElement) : theme.backgroundPanel
          }
          onMouseDown={(event) => {
            event.stopPropagation()
            graph.focusHistory()
            graph.selectRow(row)
            if (row.kind === "commit") {
              if (event.button === 2) graph.openMenu(row.commit, event.x, event.y)
              else graph.activateCommit(row.commit)
            } else if (event.button !== 2) {
              if (row.kind === "dir") graph.toggleCommitDir(row.commit.sha, row.dirPath)
              else if (row.kind === "file") graph.openCommitFile(row.commit, row.entry)
            }
          }}
        >
          {row.kind === "commit" ? (
            <CommitGraphRow commit={row.commit} width={rowWidth} inverted={false} flat={flat} compact theme={theme} />
          ) : (
            <TreeChildRow
              row={row}
              inverted={false}
              width={rowWidth - lanesOf(row, rowWidth)}
              nerdIcons={nerdIcons}
              theme={theme}
              lead={flat ? undefined : <Lanes row={row} width={rowWidth} theme={theme} />}
            />
          )}
        </box>
      ))}
    </SidebarPanel>
  )
}

type ChildRow = Exclude<GraphRow, { kind: "commit" }>

/** Lane columns that CommitGraphRow gives the commit's own row; file rows under it keep the same width. */
function lanesOf(row: ChildRow, width: number): number {
  return Math.max(1, Math.min(row.commit.graph.length, Math.floor(width * 0.4))) + 1
}

/** The lanes that run on past an expanded commit, so its files hang off the graph instead of breaking it. */
function Lanes({ row, width, theme }: { row: ChildRow; width: number; theme: Theme }) {
  const lanes = continuingLanes(row.commit)
  return (
    <>
      {graphSpans(lanes.text, lanes.colors, lanesOf(row, width) - 1).map((span, index) => (
        <span key={index} fg={laneColor(theme, span.color)}>{span.text}</span>
      ))}
      {" "}
    </>
  )
}
