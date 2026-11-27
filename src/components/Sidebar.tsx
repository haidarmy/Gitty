import { type InputRenderable, type ScrollBoxRenderable } from "@opentui/core"
import { useEffect, useRef } from "react"
import type { FileSection, FileStatus, GitFileEntry } from "../git"
import { getFileIcon, getFolderIcon } from "../icons"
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
  nerdIcons: boolean
  theme: Theme
  onFilterChange: (q: string) => void
  onFilterSubmit: () => void
  onSelectRow: (row: SidebarRow) => void
  onToggleStage: (entry: GitFileEntry) => void
  onContextMenu?: (entry: GitFileEntry, x: number, y: number) => void
  onToggleViewMode?: () => void
  showCommitBox?: boolean
  commitMessage?: string
  commitFocused?: boolean
  stagedCount?: number
  onCommitMessageChange?: (msg: string) => void
  onCommitSubmit?: () => void
  onFocusCommit?: () => void
  onBlurCommit?: () => void
  onFocusFilter?: () => void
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
  nerdIcons,
  theme,
  onFilterChange,
  onFilterSubmit,
  onSelectRow,
  onToggleStage,
  onContextMenu,
  onToggleViewMode,
  showCommitBox = false,
  commitMessage = "",
  commitFocused = false,
  stagedCount = 0,
  onCommitMessageChange,
  onCommitSubmit,
  onFocusCommit,
  onBlurCommit,
  onFocusFilter,
}: SidebarProps) {
  const scrollRef = useRef<ScrollBoxRenderable | null>(null)
  const commitInputRef = useRef<InputRenderable | null>(null)

  useEffect(() => {
    const input = commitInputRef.current
    if (!input) return
    const handleBlur = () => onBlurCommit?.()
    input.on("blurred", handleBlur)
    return () => {
      input.off("blurred", handleBlur)
    }
  }, [onBlurCommit, showCommitBox])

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

      {showCommitBox && (
        <box
          flexShrink={0}
          flexDirection="column"
          paddingLeft={1}
          paddingRight={1}
          paddingBottom={0}
          border={["bottom"]}
          borderStyle="single"
          borderColor={theme.borderSubtle}
          backgroundColor={theme.backgroundPanel}
        >
          <box
            height={3}
            flexShrink={0}
            flexDirection="row"
            alignItems="center"
            paddingLeft={1}
            paddingRight={1}
            border={true}
            borderStyle="rounded"
            borderColor={commitFocused ? theme.primary : theme.border}
            backgroundColor={theme.backgroundPanel}
            onMouseDown={(event) => {
              event.stopPropagation()
              onFocusCommit?.()
            }}
          >
            <input
              ref={commitInputRef}
              value={commitMessage}
              placeholder="Message (Enter to commit)"
              focused={commitFocused}
              onInput={(val) => onCommitMessageChange?.(val)}
              onSubmit={() => onCommitSubmit?.()}
              backgroundColor={theme.backgroundPanel}
              focusedBackgroundColor={theme.backgroundPanel}
              textColor={theme.text}
              cursorColor={theme.primary}
              flexGrow={1}
            />
          </box>
          <box
            width="100%"
            height={3}
            flexShrink={0}
            flexDirection="row"
            justifyContent="center"
            alignItems="center"
            border={true}
            borderStyle="rounded"
            borderColor={stagedCount > 0 ? theme.primary : theme.borderSubtle}
            backgroundColor={theme.backgroundPanel}
            onMouseDown={(event) => {
              event.stopPropagation()
              onCommitSubmit?.()
            }}
          >
            <text fg={stagedCount > 0 ? theme.primary : theme.textMuted}>
              <b>✓ Commit{stagedCount > 0 ? ` (${stagedCount} staged)` : ""}</b>
            </text>
          </box>
        </box>
      )}

      {showFilter && (
        <box
          height={1}
          flexShrink={0}
          flexDirection="row"
          paddingLeft={1}
          paddingRight={1}
          backgroundColor={theme.backgroundElement}
          onMouseDown={(event) => {
            event.stopPropagation()
            onFocusFilter?.()
          }}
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
              const folderIcon = getFolderIcon(row.collapsed, row.name, nerdIcons)
              const avail = Math.max(6, innerWidth - row.depth * 2 - (nerdIcons ? 6 : 4))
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
                    <span fg={theme.textMuted}>{glyph} </span>
                    {folderIcon.glyph ? (
                      <span fg={folderIcon.color}>{folderIcon.glyph} </span>
                    ) : null}
                    <span fg={theme.textMuted}>{truncateMiddle(row.name, avail)}</span>
                  </text>
                </box>
              )
            }

            const isActiveFile = row.entry.id === activeFileId
            const indicator = isSelected ? "▎" : " "
            const rails = viewMode === "tree" ? "│ ".repeat(row.depth) : ""
            const fileIcon = getFileIcon(row.entry.path, nerdIcons)
            const prefixCols = 1 + rails.length + (fileIcon.glyph ? 2 : 0)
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
                  onSelectRow(row)
                  if (event.button === 2) {
                    event.stopPropagation()
                    onContextMenu?.(row.entry, event.x, event.y)
                  }
                }}
              >
                <text>
                  <span fg={isSelected ? theme.primary : theme.backgroundPanel}>{indicator}</span>
                  <span fg={theme.borderSubtle}>{rails}</span>
                  {fileIcon.glyph ? (
                    <span fg={fileIcon.color}>{fileIcon.glyph} </span>
                  ) : null}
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
                    if (event.button === 2) {
                      onSelectRow(row)
                      onContextMenu?.(row.entry, event.x, event.y)
                    } else {
                      onToggleStage(row.entry)
                    }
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
