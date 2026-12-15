import type { DiffRenderable, ScrollBoxRenderable } from "@opentui/core"
import { useState, type RefObject } from "react"
import type { DiffSource } from "../../git/types"
import type { GraphResizeApi } from "../../hooks/useGraphResize"
import type { CommitGraphApi } from "../../hooks/useCommitGraph"
import type { OverlayState } from "../../hooks/types"
import type { ConflictResolutionApi } from "../../hooks/useConflictResolution"
import type { PickersApi } from "../../hooks/usePickers"
import type { RepoFilesApi } from "../../hooks/useRepoFiles"
import type { SidebarNavApi } from "../../hooks/useSidebarNav"
import type { StashesApi } from "../../hooks/useStashes"
import type { WorkingActionsApi } from "../../hooks/useWorkingActions"
import { DiffPane } from "../diff/DiffPane"
import type { FocusPane } from "../../keyboard/types"
import { CommitHistoryPane } from "../sidebar/CommitHistoryPane"
import { StashPane } from "../sidebar/StashPane"
import { Sidebar } from "../sidebar/Sidebar"

export interface MainWorkspaceProps {
  /** Terminal columns kept clear on the right edge (Rex widens a background box there). */
  rightGutter: number
  stats: { files: number; additions: number; deletions: number }
  /** Short terminal: leave out blank rows. */
  compact: boolean
  diffWidth: number
  sidebarVisible: boolean
  sidebarWidth: number
  sidebarResizing: boolean
  pointerDownRef: RefObject<boolean>
  onSidebarResizeStart: () => void
  selectedRowId: string | undefined
  filterOpen: boolean
  filterQuery: string
  focusPane: FocusPane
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
  stashes: StashesApi
  conflict: ConflictResolutionApi
  commitGraph: CommitGraphApi
  graphResize: GraphResizeApi
  stashResize: GraphResizeApi
  diffScrollRef: RefObject<ScrollBoxRenderable | null>
  diffRef: RefObject<DiffRenderable | null>
  setFilterQuery: (query: string) => void
  setCommitMessage: (message: string) => void
  setFocusPane: (pane: "sidebar" | "diff") => void
  setCommitFocused: (focused: boolean) => void
  setFilterOpen: (open: boolean) => void
  blurInputs: () => void
  toggleDiffView: () => void
  onHint: (label: string | undefined) => void
}

export function MainWorkspace({
  rightGutter,
  stats,
  compact,
  diffWidth,
  sidebarVisible,
  sidebarWidth,
  sidebarResizing,
  pointerDownRef,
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
  stashes,
  conflict,
  commitGraph,
  graphResize,
  stashResize,
  diffScrollRef,
  diffRef,
  setFilterQuery,
  setCommitMessage,
  setFocusPane,
  setCommitFocused,
  setFilterOpen,
  blurInputs,
  toggleDiffView,
  onHint,
}: MainWorkspaceProps) {
  const [resizeHover, setResizeHover] = useState(false)

  const activeId = repoFiles.activeEntry?.id

  return (
    <box flexGrow={1} minHeight={0} flexDirection="row" paddingRight={rightGutter}>
      {sidebarVisible ? (
        <Sidebar
          width={sidebarWidth}
          stats={stats}
          compact={compact}
          onResizeStart={onSidebarResizeStart}
          history={
            <>
              {commitGraph.layout === "sidebar" ? (
                <CommitHistoryPane
                  graph={commitGraph}
                  resize={graphResize}
                  width={sidebarWidth}
                  focused={focusPane === "history" && !overlay}
                  nerdIcons={pickers.nerdIcons}
                  theme={pickers.theme}
                />
              ) : null}
              {stashes.layout === "sidebar" ? (
                <StashPane
                  stashes={stashes}
                  resize={stashResize}
                  width={sidebarWidth}
                  focused={focusPane === "stashes" && !overlay}
                  nerdIcons={pickers.nerdIcons}
                  theme={pickers.theme}
                />
              ) : null}
            </>
          }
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
          onToggleStage={(entry) => (source.mode === "working" ? void working.handleToggleStage(entry) : nav.openFile(entry))}
          onContextMenu={source.mode === "working" ? working.handleOpenContextMenu : (entry) => nav.openFile(entry)}
          onSectionAction={working.handleSectionAction}
          onHint={onHint}
          commitMessage={commitMessage}
          commitFocused={commitFocused && !overlay && !filterOpen}
          stagedCount={working.stagedCount}
          onCommitMessageChange={setCommitMessage}
          onCommitSubmit={(message) => void working.handleCommit(message)}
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
          position="absolute"
          left={sidebarWidth - 1}
          top={0}
          width={1}
          height="100%"
          zIndex={5}
          backgroundColor={resizeHover || sidebarResizing ? pickers.theme.backgroundActive : undefined}
          flexDirection="column"
          justifyContent="center"
          onMouseOver={(event) => {
            if (pointerDownRef.current && !sidebarResizing) return
            if (event.source || event.isDragging) return
            setResizeHover(true)
          }}
          onMouseOut={() => setResizeHover(false)}
          onMouseDown={(event) => {
            event.stopPropagation()
            event.preventDefault()
            onSidebarResizeStart()
          }}
        >
          <text selectable={false} fg={pickers.theme.primary}>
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
        width={diffWidth}
        compact={compact}
        hasPrevFile={nav.adjacentFile(activeId, -1) !== undefined}
        hasNextFile={nav.adjacentFile(activeId, 1) !== undefined}
        onSelectFile={(delta) => nav.selectAdjacentFile(activeId, delta)}
        canSplit={canSplit}
        wrapMode={wrapMode}
        source={source}
        nerdIcons={pickers.nerdIcons}
        theme={pickers.theme}
        syntaxStyle={pickers.syntaxStyle}
        focused={focusPane === "diff" && !overlay}
        hunkIndex={repoFiles.hunkIndex}
        hunkCount={repoFiles.hunkCount}
        activeChunk={repoFiles.diffChunks[repoFiles.hunkIndex]}
        scrollRef={diffScrollRef}
        diffRef={diffRef}
        onToggleView={toggleDiffView}
        onOpenStashPicker={() => void stashes.openStashPicker()}
        onOpenRefPicker={() => void pickers.openRefPicker()}
        onJumpHunk={repoFiles.jumpHunk}
        onChunkContextMenu={working.handleChunkContextMenu}
        onFocusDiff={() => {
          blurInputs()
          setFocusPane("diff")
        }}
        conflict={conflict}
      />
    </box>
  )
}
