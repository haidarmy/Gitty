import type { ScrollBoxRenderable } from "@opentui/core"
import { useEffect, useRef, useState } from "react"
import type { GraphResizeApi } from "../../hooks/useGraphResize"
import type { CommitGraphApi } from "../../hooks/useCommitGraph"
import type { Theme } from "../../theme"
import { CommitGraphRow } from "../ui/CommitGraphRow"
import { ScrollIndicator } from "../ui/ScrollIndicator"
import { useReachEnd } from "../ui/useReachEnd"

export interface CommitHistoryPaneProps {
  graph: CommitGraphApi
  resize: GraphResizeApi
  width: number
  focused: boolean
  theme: Theme
}

export function CommitHistoryPane({ graph, resize, width, focused, theme }: CommitHistoryPaneProps) {
  const scrollRef = useRef<ScrollBoxRenderable | null>(null)
  const [ruleHover, setRuleHover] = useState(false)
  const rowWidth = Math.max(10, width - 2)
  const { selectedSha, filtered, query } = graph

  // Only a selection change scrolls: loading more rows must not pull the view back to the selection.
  useEffect(() => {
    if (selectedSha) scrollRef.current?.scrollChildIntoView(`history:${selectedSha}`)
  }, [selectedSha])

  useReachEnd(scrollRef, graph.historyOpen && graph.hasMore, () => void graph.loadMore())

  const emptyText = graph.loading
    ? "Loading commit history…"
    : graph.commits.length === 0
      ? "No commits yet"
      : "No matching commits"

  // Like the sidebar divider, the line shows an arrow while it can be dragged.
  const line = "─".repeat(Math.max(1, width - 1))
  const grip = Math.floor(line.length / 2)
  const showGrip = graph.historyOpen && (ruleHover || resize.resizing)

  const header = (
    <box
      height={1}
      flexShrink={0}
      paddingLeft={1}
      backgroundColor={theme.backgroundPanel}
      onMouseDown={(event) => {
        event.stopPropagation()
        graph.toggleCommitGraph()
      }}
    >
      <text selectable={false} fg={focused ? theme.primary : theme.textMuted}>
        <b>{`${graph.historyOpen ? "▾" : "▸"} GRAPH`}</b>
        {graph.loading ? " loading…" : ""}
      </text>
    </box>
  )

  const rule = (
    <box
      height={1}
      flexShrink={0}
      onMouseOver={(event) => {
        if (!event.isDragging) setRuleHover(true)
      }}
      onMouseOut={() => setRuleHover(false)}
      onMouseDown={(event) => {
        event.stopPropagation()
        event.preventDefault()
        if (graph.historyOpen) resize.startResize()
        else graph.toggleCommitGraph()
      }}
    >
      <text selectable={false} wrapMode="none" fg={showGrip ? theme.primary : theme.borderSubtle}>
        {showGrip ? `${line.slice(0, grip)}⇕${line.slice(grip + 1)}` : line}
      </text>
    </box>
  )

  if (!graph.historyOpen) {
    return (
      <box flexShrink={0} flexDirection="column" backgroundColor={theme.backgroundPanel}>
        {rule}
        {header}
      </box>
    )
  }

  return (
    <box
      height={resize.height}
      flexShrink={0}
      flexDirection="column"
      backgroundColor={theme.backgroundPanel}
      onMouseDown={(event) => {
        event.stopPropagation()
        graph.focusHistory()
      }}
    >
      {rule}
      {header}

      {graph.searchFocused || query ? (
        <box
          height={1}
          flexShrink={0}
          flexDirection="row"
          paddingLeft={1}
          paddingRight={1}
          backgroundColor={theme.backgroundElement}
          onMouseDown={(event) => {
            event.stopPropagation()
            graph.focusHistory()
            graph.setSearchFocused(true)
          }}
        >
          <text selectable={false} fg={theme.primary}>/ </text>
          <input
            value={query}
            placeholder="search commits..."
            focused={graph.searchFocused}
            onInput={graph.setQuery}
            backgroundColor={theme.backgroundElement}
            focusedBackgroundColor={theme.backgroundActive}
            textColor={theme.text}
            cursorColor={theme.primary}
            flexGrow={1}
          />
        </box>
      ) : null}

      <box flexGrow={1} minHeight={0} position="relative">
        <scrollbox
          ref={scrollRef}
          focusable={false}
          flexGrow={1}
          minHeight={0}
          scrollY
          verticalScrollbarOptions={{ visible: false }}
        >
          {filtered.length === 0 ? (
            <text selectable={false} fg={theme.textMuted}>{` ${emptyText}`}</text>
          ) : null}
          {filtered.map((commit) => {
            const selected = commit.sha === selectedSha
            return (
              <box
                  key={commit.sha}
                  id={`history:${commit.sha}`}
                  height={1}
                  flexShrink={0}
                  paddingLeft={1}
                  backgroundColor={
                    selected ? (focused ? theme.backgroundActive : theme.backgroundElement) : theme.backgroundPanel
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
                  <CommitGraphRow
                    commit={commit}
                    width={rowWidth}
                    inverted={false}
                    flat={query.trim() !== ""}
                    compact
                    theme={theme}
                  />
                </box>
            )
          })}
          {graph.hasMore && graph.loading ? <text selectable={false} fg={theme.textMuted}>{" Loading more…"}</text> : null}
        </scrollbox>
        <ScrollIndicator scrollRef={scrollRef} theme={theme} active={focused} />
      </box>
    </box>
  )
}
