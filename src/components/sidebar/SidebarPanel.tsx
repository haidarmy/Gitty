import type { ScrollBoxRenderable } from "@opentui/core"
import { useState, type ReactNode, type RefObject } from "react"
import type { Theme } from "../../theme"
import { LoadingLabel } from "../ui/LoadingLabel"
import { ScrollIndicator } from "../ui/ScrollIndicator"

export interface SidebarPanelProps {
  title: string
  /** Glyph and space before the title, or "". */
  icon?: string
  nerdIcons: boolean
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
  title, icon = "", nerdIcons, open, loading, height, resizing, width, focused, theme, query, placeholder, searchFocused,
  onQueryChange, onSearchFocus, onToggle, onFocus, onResizeStart, scrollRef, emptyText, trailing, children,
}: SidebarPanelProps) {
  const [ruleHover, setRuleHover] = useState(false)

  // A blank row until hovered or dragged, when it becomes the resize line.
  const line = "─".repeat(Math.max(1, width - 1))
  const grip = Math.floor(line.length / 2)
  const showGrip = open && (ruleHover || resizing)

  const header = (
    <box
      height={1}
      flexShrink={0}
      backgroundColor={theme.backgroundPanel}
      onMouseDown={(event) => {
        event.stopPropagation()
        onToggle()
      }}
    >
      <text selectable={false} wrapMode="none">
        <span fg={theme.textMuted}>{open ? "▾ " : "▸ "}</span>
        <span fg={theme.textMuted}>{icon}</span>
        <b fg={focused ? theme.primary : theme.text}>{title}</b>
        <LoadingLabel active={loading} nerdIcons={nerdIcons} theme={theme} />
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
      <text selectable={false} wrapMode="none" fg={theme.primary}>
        {showGrip ? `${line.slice(0, grip)}⇕${line.slice(grip + 1)}` : ""}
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
          paddingLeft={2}
          paddingRight={2}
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
            focusedBackgroundColor={theme.backgroundElement}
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
          {emptyText ? <text selectable={false} fg={theme.textMuted}>{`  ${emptyText}`}</text> : null}
          {children}
          {trailing}
        </scrollbox>
        <ScrollIndicator scrollRef={scrollRef} theme={theme} active={focused} />
      </box>
    </box>
  )
}
