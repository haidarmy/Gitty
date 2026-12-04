import type { ScrollBoxRenderable } from "@opentui/core"
import { useEffect, useRef } from "react"
import type { GraphResizeApi } from "../../hooks/useGraphResize"
import type { StashesApi } from "../../hooks/useStashes"
import type { Theme } from "../../theme"
import { StashRow } from "../ui/StashRow"
import { SidebarPanel } from "./SidebarPanel"
import { labelIcon } from "../../uiIcons"

export interface StashPaneProps {
  stashes: StashesApi
  resize: GraphResizeApi
  width: number
  focused: boolean
  nerdIcons: boolean
  theme: Theme
}

export function StashPane({ stashes, resize, width, focused, nerdIcons, theme }: StashPaneProps) {
  const scrollRef = useRef<ScrollBoxRenderable | null>(null)
  const { stashRows, stashSelectedIndex, stashQuery } = stashes
  const selectedId = stashRows[stashSelectedIndex]?.id
  // Minus the drag column and the row padding.
  const rowWidth = Math.max(10, width - 5)

  useEffect(() => {
    if (selectedId) scrollRef.current?.scrollChildIntoView(`stash-pane:${selectedId}`)
  }, [selectedId])

  const emptyText =
    stashRows.length > 0 ? null : stashes.loadingStashes ? "Loading stashes…" : stashes.stashes.length === 0 ? "No stashes" : "No matching stashes"

  return (
    <SidebarPanel
      title="Stashes"
      icon={labelIcon("stashes", nerdIcons)}
      nerdIcons={nerdIcons}
      open={stashes.panelOpen}
      loading={stashes.loadingStashes}
      height={resize.height}
      resizing={resize.resizing}
      width={width}
      focused={focused}
      theme={theme}
      query={stashQuery}
      placeholder="Search stashes"
      searchFocused={stashes.searchFocused}
      onQueryChange={(query) => {
        stashes.setStashQuery(query)
        stashes.setStashSelectedIndex(0)
      }}
      onSearchFocus={() => stashes.setSearchFocused(true)}
      onToggle={() => void stashes.openStashPicker()}
      onFocus={stashes.focusStashes}
      onResizeStart={resize.startResize}
      scrollRef={scrollRef}
      emptyText={emptyText}
    >
      {stashRows.map((row, index) => (
        <box
          key={row.id}
          id={`stash-pane:${row.id}`}
          height={1}
          flexShrink={0}
          flexDirection="row"
          justifyContent="space-between"
          paddingLeft={2}
          paddingRight={2}
          backgroundColor={
            index === stashSelectedIndex ? (focused ? theme.backgroundActive : theme.backgroundElement) : theme.backgroundPanel
          }
          onMouseDown={(event) => {
            event.stopPropagation()
            stashes.focusStashes()
            stashes.setStashSelectedIndex(index)
            if (event.button === 2 && row.kind === "file") stashes.openStashFileMenu(row.stash, row.entry, event.x, event.y)
            else if (event.button === 2 && row.kind !== "status") stashes.openStashActions(row.stash, event.x, event.y)
            else if (row.kind === "stash") void stashes.toggleStashExpanded(row.stash)
            else if (row.kind === "dir") stashes.toggleStashDir(row.stash.oid, row.dirPath)
            else if (row.kind === "file") stashes.openStashFile(row.stash, row.entry, true)
          }}
        >
          <StashRow
            row={row}
            inverted={false}
            width={rowWidth}
            nerdIcons={nerdIcons}
            theme={theme}
            onToggleStash={(item) => void stashes.toggleStashExpanded(item.stash)}
          />
        </box>
      ))}
    </SidebarPanel>
  )
}
