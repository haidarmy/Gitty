import { type ScrollBoxRenderable } from "@opentui/core"
import { useEffect, useRef } from "react"
import type { FileSection, FileStatus, GitFileEntry } from "../git"
import type { Theme } from "../theme"
import { truncateMiddle, type SidebarRow, type SidebarViewMode } from "../tree"

export interface SidebarProps {
  width: number
  rows: readonly SidebarRow[]
  selectedRowId: string | undefined
  activeFileId: string | undefined
  focused: boolean
  filterOpen: boolean
  filterQuery: string
  viewMode: SidebarViewMode
  theme: Theme
  onFilterChange: (q: string) => void
  onFilterSubmit: () => void
  onSelectRow: (row: SidebarRow) => void
  onToggleStage: (entry: GitFileEntry) => void
  onToggleViewMode?: () => void
}

function sectionColor(section: FileSection, theme: Theme): string {
  if (section === "staged") return theme.success
  if (section === "untracked") return theme.info
  return theme.primary
}

function statusColor(status: FileStatus, theme: Theme): string {
  switch (status) {
    case "M":
      return theme.warning
    case "A":
    case "?":
      return theme.diffAdded
    case "D":
      return theme.diffRemoved
    case "R":
    case "C":
      return theme.secondary
    case "U":
      return theme.error
  }
}

export function Sidebar({
  width,
  rows,
  selectedRowId,
  activeFileId,
  focused,
  filterOpen,
  filterQuery,
  viewMode,
  theme,
  onFilterChange,
  onFilterSubmit,
  onSelectRow,
  onToggleStage,
  onToggleViewMode,
}: SidebarProps) {
  const scrollRef = useRef<ScrollBoxRenderable | null>(null)

  useEffect(() => {
    if (selectedRowId && scrollRef.current) {
      scrollRef.current.scrollChildIntoView(selectedRowId)
    }
  }, [selectedRowId, rows.length])

  const innerWidth = Math.max(12, width - 1)
  const showFilter = filterOpen || filterQuery.length > 0

  return (
    <box
      width={width}
      height="100%"
      flexShrink={0}
      flexDirection="column"
      backgroundColor={theme.backgroundPanel}
      border={["right"]}
      borderStyle="single"
      borderColor={focused ? theme.borderActive : theme.borderSubtle}
    >
      <box
        height={1}
        flexShrink={0}
        flexDirection="row"
        justifyContent="space-between"
        paddingLeft={1}
        paddingRight={1}
        backgroundColor={theme.backgroundPanel}
      >
        <text fg={theme.textMuted}>
          <b>SOURCE CONTROL</b>
        </text>
        <text fg={theme.secondary} onMouseDown={onToggleViewMode}>
          [{viewMode}]
        </text>
      </box>

      {showFilter && (
        <box
          height={1}
          flexShrink={0}
          flexDirection="row"
          paddingLeft={1}
          paddingRight={1}
          backgroundColor={theme.backgroundElement}
        >
          <text fg={theme.primary}>/ </text>
          <input
            value={filterQuery}
            placeholder="filter files..."
            focused={filterOpen}
            onInput={onFilterChange}
            onSubmit={() => onFilterSubmit()}
            backgroundColor={theme.backgroundElement}
            focusedBackgroundColor={theme.backgroundActive}
            textColor={theme.text}
            cursorColor={theme.primary}
            flexGrow={1}
          />
        </box>
      )}

      <scrollbox ref={scrollRef} flexGrow={1} minHeight={0} scrollY>
        {rows.length === 0 ? (
          <box padding={1}>
            <text fg={theme.textMuted}>
              {filterQuery ? "No matching files" : "Working tree clean"}
            </text>
          </box>
        ) : (
          rows.map((row) => {
            const isSelected = row.id === selectedRowId
            const rowBg = isSelected
              ? focused
                ? theme.backgroundActive
                : theme.backgroundElement
              : theme.backgroundPanel

            if (row.kind === "section") {
              const glyph = row.collapsed ? "▸" : "▾"
              const color = sectionColor(row.section, theme)
              return (
                <box
                  key={row.id}
                  id={row.id}
                  height={1}
                  flexShrink={0}
                  flexDirection="row"
                  justifyContent="space-between"
                  paddingLeft={1}
                  paddingRight={1}
                  backgroundColor={rowBg}
                  onMouseDown={() => onSelectRow(row)}
                >
                  <text fg={color}>
                    <b>
                      {glyph} {row.label}
                    </b>
                  </text>
                  <text fg={color}>({row.count})</text>
                </box>
              )
            }

            if (row.kind === "dir") {
              const rails = "│ ".repeat(row.depth)
              const glyph = row.collapsed ? "▸" : "▾"
              const avail = Math.max(6, innerWidth - row.depth * 2 - 4)
              return (
                <box
                  key={row.id}
                  id={row.id}
                  height={1}
                  flexShrink={0}
                  flexDirection="row"
                  paddingLeft={1}
                  paddingRight={1}
                  backgroundColor={rowBg}
                  onMouseDown={() => onSelectRow(row)}
                >
                  <text>
                    <span fg={theme.borderSubtle}>{rails}</span>
                    <span fg={theme.textMuted}>
                      {glyph} {truncateMiddle(row.name, avail)}
                    </span>
                  </text>
                </box>
              )
            }

            const isActiveFile = row.entry.id === activeFileId
            const indicator = isSelected ? "▎" : " "
            const rails = viewMode === "tree" ? "│ ".repeat(row.depth) : ""
            const prefixCols = 1 + rails.length
            const statusCols = 2
            const maxNameCols = Math.max(6, innerWidth - prefixCols - statusCols - 1)
            const display = truncateMiddle(row.displayName, maxNameCols)
            const remCols = Math.max(0, maxNameCols - display.length - 1)
            const dirSuffix =
              viewMode === "list" && row.dirLabel && remCols >= 3
                ? ` ${truncateMiddle(row.dirLabel, remCols)}`
                : ""

            return (
              <box
                key={row.id}
                id={row.id}
                height={1}
                flexShrink={0}
                flexDirection="row"
                justifyContent="space-between"
                paddingRight={1}
                backgroundColor={rowBg}
                onMouseDown={(event) => {
                  if (event.button === 2) {
                    onToggleStage(row.entry)
                  } else {
                    onSelectRow(row)
                  }
                }}
              >
                <text>
                  <span fg={isSelected ? theme.primary : theme.backgroundPanel}>{indicator}</span>
                  <span fg={theme.borderSubtle}>{rails}</span>
                  {isActiveFile ? (
                    <b fg={theme.text}>{display}</b>
                  ) : (
                    <span fg={theme.text}>{display}</span>
                  )}
                  {dirSuffix ? <span fg={theme.textMuted}>{dirSuffix}</span> : null}
                </text>
                <text
                  fg={statusColor(row.entry.status, theme)}
                  onMouseDown={(event) => {
                    event.stopPropagation()
                    onToggleStage(row.entry)
                  }}
                >
                  <b>{row.entry.status}</b>
                </text>
              </box>
            )
          })
        )}
      </scrollbox>
    </box>
  )
}
