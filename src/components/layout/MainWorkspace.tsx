import type { BoxRenderable, DiffRenderable, ScrollBoxRenderable } from "@opentui/core"
import { useRef, useState, type RefObject } from "react"
import type { DiffSource } from "../../git/types"
import type { OverlayState } from "../../hooks/types"
import type { PickersApi } from "../../hooks/usePickers"
import type { RepoFilesApi } from "../../hooks/useRepoFiles"
import type { SidebarNavApi } from "../../hooks/useSidebarNav"
import type { WorkingActionsApi } from "../../hooks/useWorkingActions"
import { DiffPane } from "../diff/DiffPane"
import { Sidebar } from "../sidebar/Sidebar"

export interface MainWorkspaceProps {
  sidebarVisible: boolean
  sidebarWidth: number
  onSidebarResizeStart: () => void
  selectedRowId: string | undefined
  filterOpen: boolean
  filterQuery: string
  focusPane: "sidebar" | "diff"
  overlay: OverlayState
  diffView: "split" | "unified"
  canSplit: boolean
  wrapMode: "none" | "char"
  source: DiffSource
  commitMessage: string
  commitFocused: boolean
  repoFiles: RepoFilesApi
  nav: SidebarNavApi
  working: WorkingActionsApi
  pickers: PickersApi
  diffScrollRef: RefObject<ScrollBoxRenderable | null>
  diffRef: RefObject<DiffRenderable | null>
  setFilterQuery: (query: string) => void
  setCommitMessage: (message: string) => void
  setFocusPane: (pane: "sidebar" | "diff") => void
  setCommitFocused: (focused: boolean) => void
  setFilterOpen: (open: boolean) => void
  blurInputs: () => void
  toggleDiffView: () => void
}

export function MainWorkspace({
  sidebarVisible,
  sidebarWidth,
  onSidebarResizeStart,
  selectedRowId,
  filterOpen,
  filterQuery,
  focusPane,
  overlay,
  diffView,
  canSplit,
  wrapMode,
  source,
  commitMessage,
  commitFocused,
  repoFiles,
  nav,
  working,
  pickers,
  diffScrollRef,
  diffRef,
  setFilterQuery,
  setCommitMessage,
  setFocusPane,
  setCommitFocused,
  setFilterOpen,
  blurInputs,
  toggleDiffView,
}: MainWorkspaceProps) {
  const [resizeHover, setResizeHover] = useState(false)
  const [resizeHoverRow, setResizeHoverRow] = useState(0)
  const dividerRef = useRef<BoxRenderable | null>(null)

  const trackDividerHover = (y: number) => {
    const top = dividerRef.current?.y ?? 0
    setResizeHoverRow(Math.max(0, Math.round(y - top)))
  }

  return (
    <box flexGrow={1} minHeight={0} flexDirection="row">
      {sidebarVisible ? (
        <Sidebar
          width={sidebarWidth}
          onResizeStart={onSidebarResizeStart}
          resizeHover={resizeHover}
          rows={nav.rows}
          selectedRowId={selectedRowId}
          activeFileId={repoFiles.activeEntry?.id}
          focused={focusPane === "sidebar" && !overlay}
          filterOpen={filterOpen}
          filterQuery={filterQuery}
          viewMode={nav.viewMode}
          nerdIcons={pickers.nerdIcons}
          theme={pickers.theme}
          onFilterChange={setFilterQuery}
          onFilterSubmit={() => {
            blurInputs()
            setFocusPane("sidebar")
          }}
          onSelectRow={nav.handleSelectRow}
          onToggleStage={(entry) => void working.handleToggleStage(entry)}
          onContextMenu={working.handleOpenContextMenu}
          onToggleViewMode={nav.toggleViewMode}
          showCommitBox={source.mode === "working"}
          commitMessage={commitMessage}
          commitFocused={commitFocused && !overlay && !filterOpen}
          stagedCount={working.stagedCount}
          onCommitMessageChange={setCommitMessage}
          onCommitSubmit={() => void working.handleCommit()}
          onFocusCommit={working.focusCommit}
          onBlurCommit={() => setCommitFocused(false)}
          onFocusFilter={() => {
            setCommitFocused(false)
            setFocusPane("sidebar")
            setFilterOpen(true)
          }}
        />
      ) : null}

      {sidebarVisible ? (
        <box
          ref={dividerRef}
          position="absolute"
          left={sidebarWidth - 1}
          top={0}
          width={1}
          height="100%"
          zIndex={5}
          flexDirection="column"
          paddingTop={resizeHover ? resizeHoverRow : 0}
          onMouseOver={(event) => {
            setResizeHover(true)
            trackDividerHover(event.y)
          }}
          onMouseMove={(event) => trackDividerHover(event.y)}
          onMouseOut={() => setResizeHover(false)}
          onMouseDown={(event) => {
            event.stopPropagation()
            trackDividerHover(event.y)
            onSidebarResizeStart()
          }}
        >
          <text fg={pickers.theme.primary}>
            <b>{resizeHover ? "⇔" : ""}</b>
          </text>
        </box>
      ) : null}

      <DiffPane
        entry={repoFiles.activeEntry}
        patch={repoFiles.patch}
        loading={repoFiles.loadingPatch}
        error={repoFiles.patchError}
        view={diffView}
        canSplit={canSplit}
        wrapMode={wrapMode}
        source={source}
        nerdIcons={pickers.nerdIcons}
        theme={pickers.theme}
        syntaxStyle={pickers.syntaxStyle}
        focused={focusPane === "diff" && !overlay}
        hunkIndex={repoFiles.hunkIndex}
        hunkCount={repoFiles.hunkCount}
        scrollRef={diffScrollRef}
        diffRef={diffRef}
        onToggleView={toggleDiffView}
        onOpenRefPicker={() => void pickers.openRefPicker()}
        onJumpHunk={repoFiles.jumpHunk}
        onOpenChunkMenu={(x, y) => working.handleOpenChunkMenu(x, y)}
        onChunkContextMenu={working.handleChunkContextMenu}
        onFocusDiff={() => {
          blurInputs()
          setFocusPane("diff")
        }}
      />
    </box>
  )
}
