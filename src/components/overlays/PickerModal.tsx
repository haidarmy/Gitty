import { useEffect, useRef, type ReactNode } from "react"
import type { ScrollBoxRenderable } from "@opentui/core"
import type { Theme } from "../../theme"
import { ScrollIndicator } from "../ui/ScrollIndicator"
import { useReachEnd } from "../ui/useReachEnd"
import { ModalBackdrop } from "./ModalBackdrop"
import { PickerSearchRow, type PickerSearch } from "./PickerSearchRow"

export interface PickerGroup<T> {
  title?: string
  items: readonly T[]
}

export interface PickerModalProps<T> {
  title: ReactNode
  hint?: ReactNode
  theme: Theme
  termWidth: number
  termHeight: number
  minWidth?: number
  maxWidth?: number
  maxHeight?: number
  paddingX?: number
  /** Anchored popup at the pointer instead of a centered dialog. */
  anchor?: { x: number; y: number }
  /** Full-screen click-catcher that closes the popup. */
  backdrop?: boolean
  search?: PickerSearch
  groups: readonly PickerGroup<T>[]
  idOf: (item: T) => string
  rowIdPrefix: string
  onHoverIndex?: (index: number) => void
  selectedIndex: number
  onContextMenu?: (item: T, x: number, y: number) => void
  rowJustifyContent?: "flex-start" | "space-between"
  onSelect: (item: T) => void
  onClose?: () => void
  emptyText: ReactNode
  /** One line pinned under the list. */
  footer?: ReactNode
  /** Called while scrolled near the bottom, for paged lists. */
  onReachEnd?: () => void
  selectedBg?: "primary" | "active"
  /** Thin rules under the header and between groups, instead of blank rows. */
  dividers?: boolean
  renderRow: (item: T, selected: boolean, width: number) => ReactNode
}

/**
 * Shared picker surface: command palette, repo/ref/theme switchers, context menus.
 * Owns positioning, header, search row, scroll-into-view and the hover/keyboard
 * arbitration that keeps a stationary pointer from resetting arrow navigation.
 */
export function PickerModal<T>({
  title,
  hint,
  theme,
  termWidth,
  termHeight,
  minWidth = 44,
  maxWidth = 72,
  maxHeight = 26,
  paddingX = 2,
  anchor,
  backdrop = true,
  search,
  groups,
  idOf,
  rowIdPrefix,
  selectedIndex,
  rowJustifyContent = "space-between",
  onContextMenu,
  onSelect,
  onClose,
  emptyText,
  selectedBg = "primary",
  dividers = false,
  renderRow,
  footer,
  onReachEnd,
  onHoverIndex,
}: PickerModalProps<T>) {
  const scrollRef = useRef<ScrollBoxRenderable | null>(null)
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null)
  const lastHoveredIndexRef = useRef<number | null>(null)
  const ignoreHoverUntilRef = useRef(0)
  const fromHoverRef = useRef(false)

  const flat = groups.flatMap((group) => group.items)
  const selectedItem = flat[selectedIndex]
  const contentRows =
    groups.reduce((sum, group) => sum + group.items.length + (group.title ? 1 : 0), 0) +
    Math.max(0, (dividers ? groups : groups.filter((group) => group.title)).length - 1)

  const prevIndexRef = useRef<number | null>(null)
  const prevListRef = useRef<{ selected?: string; first?: string; length: number }>({ length: 0 })
  useReachEnd(scrollRef, onReachEnd !== undefined, () => onReachEnd?.())

  useEffect(() => {
    const list = {
      selected: selectedItem === undefined ? undefined : idOf(selectedItem),
      first: flat[0] === undefined ? undefined : idOf(flat[0]),
      length: flat.length,
    }
    const previous = prevListRef.current
    prevListRef.current = list
    // Re-renders and rows appended below must not move the scroll position the user chose.
    const unchanged =
      list.selected === previous.selected && list.first === previous.first && list.length >= previous.length
    if (unchanged) return
    if (fromHoverRef.current) {
      fromHoverRef.current = false
      return
    }
    const prevIndex = prevIndexRef.current
    prevIndexRef.current = selectedIndex
    if (prevIndex !== null && prevIndex !== selectedIndex) {
      // Only a keyboard-driven move can slide rows under a stationary pointer.
      ignoreHoverUntilRef.current = Date.now() + 250
    }
    lastHoveredIndexRef.current = null
    if (!scrollRef.current) return
    if (selectedIndex === 0) {
      scrollRef.current.scrollTo(0)
    } else if (selectedItem !== undefined) {
      scrollRef.current.scrollChildIntoView(`${rowIdPrefix}${idOf(selectedItem)}`)
    }
  }, [selectedIndex, selectedItem, flat.length, rowIdPrefix, idOf])

  const width = Math.min(maxWidth, Math.max(minWidth, termWidth - 4))
  const padY = 1
  const topChrome = 2 + padY * 2 + (search ? 2 : 0) + (footer ? 1 : 0) // header + gap + vertical padding (+ search row and gap, footer)
  const wantedHeight = anchor ? contentRows + topChrome : maxHeight
  const height = Math.max(6, Math.min(wantedHeight, termHeight - 2))
  const left = anchor
    ? Math.max(0, Math.min(anchor.x, termWidth - width))
    : Math.max(1, Math.floor((termWidth - width) / 2))
  const top = anchor
    ? Math.max(0, Math.min(anchor.y, termHeight - height))
    : Math.max(1, Math.floor((termHeight - height) / 2))
  const rowWidth = width - paddingX * 2
  const hover = (index: number) => {
    if (!onHoverIndex || selectedIndex === index) return
    fromHoverRef.current = true
    onHoverIndex(index)
  }
  const pointerMoved = (x: number, y: number) => {
    const prev = lastPointerRef.current
    if (prev && prev.x === x && prev.y === y) return false
    lastPointerRef.current = { x, y }
    return true
  }
  // Renderer emits `over` for rows sliding under a stationary cursor, so both
  // events share the coordinate guard; only a real pointer move can hover.
  const pointerEnter = (x: number, y: number, index: number) => {
    if (!pointerMoved(x, y)) return
    if (Date.now() < ignoreHoverUntilRef.current) return
    if (lastHoveredIndexRef.current === index) return
    lastHoveredIndexRef.current = index
    hover(index)
  }

  let flatIndex = 0

  return (
    <>
      {backdrop && onClose ? (
        <ModalBackdrop theme={theme} termWidth={termWidth} termHeight={termHeight} onClose={onClose} />
      ) : null}
      <box
        position="absolute"
        left={left}
        top={top}
        width={width}
        height={height}
        zIndex={20}
        backgroundColor={anchor ? theme.backgroundElement : theme.backgroundPanel}
        paddingTop={padY}
        paddingBottom={padY}
        flexDirection="column"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <box
          height={1}
          flexShrink={0}
          paddingLeft={paddingX}
          paddingRight={paddingX}
          flexDirection="row"
          justifyContent="space-between"
        >
          <text selectable={false} fg={anchor ? theme.textMuted : theme.text}>
            <b>{title}</b>
          </text>
          {hint === undefined ? null : typeof hint === "string" ? (
            <text selectable={false} fg={theme.textMuted}>{hint}</text>
          ) : (
            hint
          )}
        </box>

        {dividers ? <Divider theme={theme} paddingX={paddingX} /> : <box height={1} flexShrink={0} />}

        {search ? (
          <PickerSearchRow
            search={search}
            theme={theme}
            paddingX={paddingX}
            onSubmit={() => {
              if (selectedItem !== undefined) onSelect(selectedItem)
              else search.onSubmit?.()
            }}
          />
        ) : null}

        <box flexGrow={1} minHeight={0} position="relative">
        <scrollbox ref={scrollRef} focusable={false} flexGrow={1} minHeight={0} scrollY verticalScrollbarOptions={{ visible: false }}>
          {flat.length === 0 ? (
            <box paddingLeft={paddingX} paddingRight={paddingX}>
              <text selectable={false} fg={theme.textMuted}>{emptyText}</text>
            </box>
          ) : (
            groups.map((group, groupIdx) => (
                <box
                  key={group.title ?? `group-${groupIdx}`}
                  flexDirection="column"
                  flexShrink={0}
                  marginTop={groupIdx > 0 && !dividers ? 1 : 0}
                >
                  {groupIdx > 0 && dividers ? <Divider theme={theme} paddingX={paddingX} /> : null}
                  {group.title ? (
                    <box height={1} flexShrink={0} paddingLeft={paddingX} paddingRight={paddingX}>
                      <text selectable={false} fg={theme.accent}>
                        <b>{group.title}</b>
                      </text>
                    </box>
                  ) : null}
                  {group.items.map((item) => {
                    const index = flatIndex++
                    const selected = index === selectedIndex
                    return (
                      <box
                        key={idOf(item)}
                        id={`${rowIdPrefix}${idOf(item)}`}
                        height={1}
                        flexShrink={0}
                        flexDirection="row"
                        justifyContent={rowJustifyContent}
                        paddingLeft={paddingX}
                        paddingRight={paddingX}
                        backgroundColor={
                          selected
                            ? selectedBg === "primary"
                              ? theme.primary
                              : theme.backgroundActive
                            : undefined
                        }
                        onMouseOver={(event) => pointerEnter(event.x, event.y, index)}
                        onMouseMove={(event) => pointerEnter(event.x, event.y, index)}
                        onMouseDown={(event) => {
                          event.stopPropagation()
                          if (event.button === 2) {
                            onContextMenu?.(item, event.x, event.y)
                          } else {
                            onSelect(item)
                          }
                        }}
                      >
                        {renderRow(item, selected, rowWidth)}
                      </box>
                    )
                  })}
                </box>
            ))
          )}
        </scrollbox>
        <ScrollIndicator scrollRef={scrollRef} theme={theme} />
        </box>
        {footer ? <box height={1} flexShrink={0} paddingLeft={paddingX}>{footer}</box> : null}
      </box>
    </>
  )
}

function Divider({ theme, paddingX }: { theme: Theme; paddingX: number }) {
  return (
    <box height={1} flexShrink={0} paddingLeft={paddingX} paddingRight={paddingX} overflow="hidden">
      <text selectable={false} wrapMode="none" fg={theme.borderSubtle}>{"─".repeat(200)}</text>
    </box>
  )
}
