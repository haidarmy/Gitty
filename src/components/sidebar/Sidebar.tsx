import { type InputRenderable, type ScrollBoxRenderable } from "@opentui/core"
import { useEffect, useRef, useState, type ReactNode } from "react"
import type { FileSection, GitFileEntry } from "../../git/types"
import type { Theme } from "../../theme"
import type { RowActionId } from "../../tree/rowActions"
import type { SidebarRow, SidebarViewMode } from "../../tree/types"
import { ScrollIndicator } from "../ui/ScrollIndicator"
import { CommitBox } from "./CommitBox"
import { FileRow } from "./FileRow"
import { FilterBar } from "./FilterBar"
import { DirRow, SectionRow } from "./SectionRow"

export interface SidebarProps {
  width: number
  stats: { files: number; additions: number; deletions: number }
  /** Short terminal: leave out blank rows. */
  compact: boolean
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
  onFileAction?: (entry: GitFileEntry, id: RowActionId) => void
  onSectionAction?: (section: FileSection, id: RowActionId) => void
  commitMessage?: string
  commitFocused?: boolean
  stagedCount?: number
  onCommitMessageChange?: (msg: string) => void
  onCommitSubmit?: () => void
  onFocusCommit?: () => void
  onBlurCommit?: () => void
  onFocusFilter?: () => void
  onResizeStart?: () => void
  /** Commit graph section pinned under the file list. */
  history?: ReactNode
}

export function Sidebar({
  width,
  stats,
  compact,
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
  onFileAction,
  onSectionAction,
  commitMessage = "",
  commitFocused = false,
  stagedCount = 0,
  onCommitMessageChange,
  onCommitSubmit,
  onFocusCommit,
  onBlurCommit,
  onFocusFilter,
  onResizeStart,
  history,
}: SidebarProps) {
  const scrollRef = useRef<ScrollBoxRenderable | null>(null)
  const commitInputRef = useRef<InputRenderable | null>(null)
  const [hoveredRowId, setHoveredRowId] = useState<string | undefined>(undefined)

  useEffect(() => {
    const input = commitInputRef.current
    if (!input) return
    const handleBlur = () => onBlurCommit?.()
    input.on("blurred", handleBlur)
    return () => {
      input.off("blurred", handleBlur)
    }
  }, [onBlurCommit])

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
      paddingTop={compact ? 0 : 1}
      paddingBottom={compact ? 0 : 1}
      onMouseDown={(event) => {
        if (!onResizeStart || event.x < width - 1) return
        event.stopPropagation()
        event.preventDefault()
        onResizeStart()
      }}
    >
      <box
        height={1}
        flexShrink={0}
        flexDirection="row"
        justifyContent="space-between"
        paddingLeft={2}
        paddingRight={2}
        marginBottom={compact ? 0 : 1}
      >
        <text selectable={false} wrapMode="none">
          <b fg={focused ? theme.primary : theme.text}>Files</b>
          <span fg={theme.textMuted}>{` ${stats.files} `}</span>
          <span fg={theme.diffAdded}>{` +${stats.additions}`}</span>
          <span fg={theme.diffRemoved}>{` -${stats.deletions}`}</span>
        </text>
      </box>

      <CommitBox
        theme={theme}
        compact={compact}
        commitMessage={commitMessage}
        commitFocused={commitFocused}
        stagedCount={stagedCount}
        inputRef={commitInputRef}
        onCommitMessageChange={onCommitMessageChange}
        onCommitSubmit={onCommitSubmit}
        onFocusCommit={onFocusCommit}
      />

      {showFilter && (
        <FilterBar
          theme={theme}
          filterOpen={filterOpen}
          filterQuery={filterQuery}
          onFilterChange={onFilterChange}
          onFilterSubmit={onFilterSubmit}
          onFocusFilter={onFocusFilter}
        />
      )}

      <box flexGrow={1} minHeight={0} position="relative">
        <scrollbox ref={scrollRef} flexGrow={1} minHeight={0} scrollY verticalScrollbarOptions={{ visible: false }}>
        {rows.length === 0 ? (
          <box paddingLeft={2} paddingRight={2}>
            <text selectable={false} fg={theme.textMuted}>
              {filterQuery ? "No matching files" : "Working tree clean"}
            </text>
          </box>
        ) : (
          rows.map((row, rowIndex) => {
            const rowBg =
              row.id === selectedRowId
                ? focused
                  ? theme.backgroundActive
                  : theme.backgroundElement
                : theme.backgroundPanel
            const showActions = row.id === hoveredRowId || (focused && row.id === selectedRowId)

            if (row.kind === "section") {
              return (
                <SectionRow
                  key={row.id}
                  row={row}
                  rowBg={rowBg}
                  gapAbove={rowIndex > 0 && !compact}
                  theme={theme}
                  onSelectRow={onSelectRow}
                  showActions={showActions}
                  onAction={onSectionAction}
                  onHover={setHoveredRowId}
                />
              )
            }

            if (row.kind === "dir") {
              return (
                <DirRow
                  key={row.id}
                  row={row}
                  rowBg={rowBg}
                  innerWidth={innerWidth}
                  nerdIcons={nerdIcons}
                  theme={theme}
                  onSelectRow={onSelectRow}
                />
              )
            }

            return (
              <FileRow
                key={row.id}
                row={row}
                rowBg={rowBg}
                innerWidth={innerWidth}
                selected={row.id === selectedRowId}
                active={row.entry.id === activeFileId}
                viewMode={viewMode}
                nerdIcons={nerdIcons}
                theme={theme}
                onSelectRow={onSelectRow}
                onToggleStage={onToggleStage}
                onContextMenu={onContextMenu}
                showActions={showActions}
                onAction={onFileAction}
                onHover={setHoveredRowId}
              />
            )
          })
        )}
        </scrollbox>
        <ScrollIndicator scrollRef={scrollRef} theme={theme} active={focused} />
      </box>
      {history}
    </box>
  )
}
