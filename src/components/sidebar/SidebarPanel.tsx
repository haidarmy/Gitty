import type { ScrollBoxRenderable } from "@opentui/core"
import { useState, type ReactNode, type RefObject } from "react"
import type { Theme } from "../../theme"
import { ScrollIndicator } from "../ui/ScrollIndicator"

export interface SidebarPanelProps {
  title: string
  open: boolean
  loading: boolean
  /** Rows of the expanded section, resizable by dragging its top rule. */
  height: number
  resizing: boolean
  width: number
  focused: boolean
  theme: Theme
  query: string
  placeholder: string
  searchFocused: boolean
  onQueryChange: (query: string) => void
  onSearchFocus: () => void
  onToggle: () => void
  onFocus: () => void
  onResizeStart: () => void
  scrollRef: RefObject<ScrollBoxRenderable | null>
  /** Shown instead of rows when the list is empty. */
  emptyText: string | null
  /** Pinned under the rows inside the scroll area. */
  trailing?: ReactNode
  children: ReactNode
}

/** A collapsible, resizable section pinned under the file list: rule, header, search, scrolling rows. */
export function SidebarPanel({
  title, open, loading, height, resizing, width, focused, theme, query, placeholder, searchFocused,
  onQueryChange, onSearchFocus, onToggle, onFocus, onResizeStart, scrollRef, emptyText, trailing, children,
}: SidebarPanelProps) {
  const [ruleHover, setRuleHover] = useState(false)

  // Like the sidebar divider, the line shows an arrow while it can be dragged.
  const line = "─".repeat(Math.max(1, width - 1))
  const grip = Math.floor(line.length / 2)
  const showGrip = open && (ruleHover || resizing)

  const header = (
    <box
      height={1}
      flexShrink={0}
      paddingLeft={1}
      backgroundColor={theme.backgroundPanel}
      onMouseDown={(event) => {
        event.stopPropagation()
        onToggle()
      }}
    >
      <text selectable={false} fg={focused ? theme.primary : theme.textMuted}>
        <b>{`${open ? "▾" : "▸"} ${title}`}</b>
        {loading ? " loading…" : ""}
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
        if (open) onResizeStart()
        else onToggle()
      }}
    >
      <text selectable={false} wrapMode="none" fg={showGrip ? theme.primary : theme.borderSubtle}>
        {showGrip ? `${line.slice(0, grip)}⇕${line.slice(grip + 1)}` : line}
      </text>
    </box>
  )

  if (!open) {
    return (
      <box flexShrink={0} flexDirection="column" backgroundColor={theme.backgroundPanel}>
        {rule}
        {header}
      </box>
    )
  }

  return (
    <box
      height={height}
      flexShrink={0}
      flexDirection="column"
      backgroundColor={theme.backgroundPanel}
      onMouseDown={(event) => {
        event.stopPropagation()
        onFocus()
      }}
    >
      {rule}
      {header}

      {searchFocused || query ? (
        <box
          height={1}
          flexShrink={0}
          flexDirection="row"
          paddingLeft={1}
          paddingRight={1}
          backgroundColor={theme.backgroundElement}
          onMouseDown={(event) => {
            event.stopPropagation()
            onFocus()
            onSearchFocus()
          }}
        >
          <text selectable={false} fg={theme.primary}>/ </text>
          <input
            value={query}
            placeholder={placeholder}
            focused={searchFocused}
            onInput={onQueryChange}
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
          {emptyText ? <text selectable={false} fg={theme.textMuted}>{` ${emptyText}`}</text> : null}
          {children}
          {trailing}
        </scrollbox>
        <ScrollIndicator scrollRef={scrollRef} theme={theme} active={focused} />
      </box>
    </box>
  )
}
