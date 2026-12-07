import { type DiffRenderable, type ScrollBoxRenderable } from "@opentui/core"
import { useRef, useState, type RefObject } from "react"
import type { DiffSource, RepoContext } from "../../git/types"
import type { OverlayState, SetOverlay } from "../../hooks/types"
import type { ConflictResolutionApi } from "../../hooks/useConflictResolution"
import type { PickersApi } from "../../hooks/usePickers"
import type { RepoFilesApi } from "../../hooks/useRepoFiles"
import type { SidebarNavApi } from "../../hooks/useSidebarNav"
import type { SidebarResizeApi } from "../../hooks/useSidebarResize"
import type { WorkingActionsApi } from "../../hooks/useWorkingActions"
import type { CommitGraphApi } from "../../hooks/useCommitGraph"
import type { WorkspaceReposApi } from "../../hooks/useWorkspaceRepos"
import type { StashesApi } from "../../hooks/useStashes"
import type { FocusPane } from "../../keyboard/types"
import { COLLAPSED_HEIGHT, footerRows, GRAPH_MIN_HEIGHT, isCompactHeight, useGraphResize } from "../../hooks/useGraphResize"
import { computePatchStats } from "../../tree/text"
import type { BranchPickerApi } from "../../hooks/useBranchPicker"
import type { ToastApi } from "../../hooks/useToast"
import { Toast } from "../ui/Toast"
import { Footer } from "./Footer"
import { MainWorkspace } from "./MainWorkspace"
import { OverlayStack } from "./OverlayStack"

export interface AppViewProps {
  repoFiles: RepoFilesApi
  nav: SidebarNavApi
  working: WorkingActionsApi
  pickers: PickersApi
  workspace: WorkspaceReposApi
  stashes: StashesApi
  branches: BranchPickerApi
  commitGraph: CommitGraphApi
  conflict: ConflictResolutionApi
  repo: RepoContext
  source: DiffSource
  toast: ToastApi
  diffView: "split" | "unified"
  canSplit: boolean
  wrapMode: "none" | "char"
  sidebarVisible: boolean
  sidebarResize: SidebarResizeApi
  selectedRowId: string | undefined
  filterOpen: boolean
  filterQuery: string
  focusPane: FocusPane
  overlay: OverlayState
  setOverlay: SetOverlay
  termWidth: number
  termHeight: number
  commitMessage: string
  commitFocused: boolean
  diffScrollRef: RefObject<ScrollBoxRenderable | null>
  diffRef: RefObject<DiffRenderable | null>
  setFilterQuery: (query: string) => void
  setCommitMessage: (message: string) => void
  setFocusPane: (pane: "sidebar" | "diff") => void
  setCommitFocused: (focused: boolean) => void
  setFilterOpen: (open: boolean) => void
  blurInputs: () => void
  toggleDiffView: () => void
  toggleSidebar: () => void
  onExit: () => void
  /** Terminal columns kept clear on the right edge. */
  rightGutter?: number
}

export function AppView({
  repoFiles,
  nav,
  working,
  pickers,
  workspace,
  repo,
  stashes,
  branches,
  conflict,
  commitGraph,
  source,
  toast,
  diffView,
  canSplit,
  wrapMode,
  sidebarVisible,
  sidebarResize,
  selectedRowId,
  filterOpen,
  filterQuery,
  focusPane,
  overlay,
  setOverlay,
  termWidth,
  termHeight,
  commitMessage,
  commitFocused,
  diffScrollRef,
  diffRef,
  setFilterQuery,
  setCommitMessage,
  setFocusPane,
  setCommitFocused,
  setFilterOpen,
  blurInputs,
  toggleDiffView,
  toggleSidebar,
  onExit,
  rightGutter = 0,
}: AppViewProps) {
  const stats = computePatchStats(repoFiles.files)
  const conflictCount = repoFiles.files.filter((f) => f.section === "conflicts").length
  const sidebarWidth = sidebarResize.width
  const pointerDownRef = useRef(false)
  const [hoverHint, setHoverHint] = useState<string | undefined>(undefined)
  // The stash section sits below the graph. It can only grow until the graph's minimum still fits;
  // the graph yields to whatever height the stash section has.
  const stashResize = useGraphResize(termHeight, commitGraph.historyOpen ? GRAPH_MIN_HEIGHT : COLLAPSED_HEIGHT)
  const stashRows = stashes.layout !== "sidebar" ? 0 : stashes.panelOpen ? stashResize.height : COLLAPSED_HEIGHT
  const graphResize = useGraphResize(termHeight, stashRows, stashRows)
  return (
    <box
      width="100%"
      height="100%"
      flexDirection="column"
      backgroundColor={pickers.theme.background}
      onMouseDown={() => {
        pointerDownRef.current = true
        if (!overlay) {
          blurInputs()
        }
      }}
      onMouseDrag={(event) => {
        sidebarResize.resizeTo(event.x)
        graphResize.resizeTo(event.y)
        stashResize.resizeTo(event.y)
      }}
      onMouseMove={(event) => {
        sidebarResize.resizeTo(event.x)
        graphResize.resizeTo(event.y)
        stashResize.resizeTo(event.y)
      }}
      onMouseUp={() => {
        pointerDownRef.current = false
        sidebarResize.endResize()
        graphResize.endResize()
        stashResize.endResize()
      }}
      onMouseDragEnd={() => {
        pointerDownRef.current = false
        sidebarResize.endResize()
        graphResize.endResize()
        stashResize.endResize()
      }}
    >
      <MainWorkspace
        rightGutter={rightGutter}
        stats={computePatchStats(repoFiles.workingFiles)}
        diffWidth={Math.max(20, termWidth - rightGutter - sidebarWidth)}
        compact={isCompactHeight(termHeight)}
        sidebarVisible={sidebarVisible}
        sidebarWidth={sidebarWidth}
        sidebarResizing={sidebarResize.resizing}
        pointerDownRef={pointerDownRef}
        onSidebarResizeStart={sidebarResize.startResize}
        selectedRowId={selectedRowId}
        filterOpen={filterOpen}
        filterQuery={filterQuery}
        focusPane={focusPane}
        overlay={overlay}
        diffView={diffView}
        canSplit={canSplit}
        wrapMode={wrapMode}
        source={source}
        commitMessage={commitMessage}
        commitFocused={commitFocused}
        repoFiles={repoFiles}
        nav={nav}
        working={working}
        stashes={stashes}
        pickers={pickers}
        conflict={conflict}
        commitGraph={commitGraph}
        graphResize={graphResize}
        stashResize={stashResize}
        diffScrollRef={diffScrollRef}
        diffRef={diffRef}
        setFilterQuery={setFilterQuery}
        setCommitMessage={setCommitMessage}
        setFocusPane={setFocusPane}
        setCommitFocused={setCommitFocused}
        setFilterOpen={setFilterOpen}
        blurInputs={blurInputs}
        toggleDiffView={toggleDiffView}
        onHint={setHoverHint}
      />

      <Footer
        theme={pickers.theme}
        termWidth={termWidth - rightGutter}
        height={footerRows(termHeight)}
        repoName={workspace.repoName}
        branch={repo.branch}
        nerdIcons={pickers.nerdIcons}
        source={source}
        stats={sidebarVisible ? null : stats}
        mergeState={repoFiles.mergeState}
        conflictCount={conflictCount}
        hasMultipleRepos={workspace.displayWorkspaceRepos.length > 1}
        hoverHint={hoverHint}
        focusPane={focusPane}
        onOpenRepoPicker={() => void pickers.openRepoPicker()}
        onOpenBranchPicker={() => void branches.openBranchPicker()}
        onOpenCommandPalette={pickers.openCommandPalette}
        onExit={onExit}
        onOpenStashPicker={stashes.openStashPicker}
        sidebarVisible={sidebarVisible}
        onToggleSidebar={toggleSidebar}
        onToggleCommitGraph={commitGraph.toggleCommitGraph}
        onQuitStashMode={stashes.quitStashMode}
      />
      {toast.toasts.current ? (
        <Toast
          toast={toast.toasts.current}
          pending={toast.toasts.queue.length}
          theme={pickers.theme}
          termWidth={termWidth}
          onHover={toast.setHovered}
          onDismiss={toast.dismiss}
        />
      ) : null}
      <OverlayStack
        overlay={overlay}
        setOverlay={setOverlay}
        theme={pickers.theme}
        termWidth={termWidth}
        termHeight={termHeight}
        hunkCount={repoFiles.hunkCount}
        repoRoot={repo.root}
        pickers={pickers}
        working={working}
        workspace={workspace}
        stashes={stashes}
        branches={branches}
        commitGraph={commitGraph}
        settingValues={{
          themeName: pickers.themeName,
          themeMode: pickers.themeMode,
          nerdIcons: pickers.nerdIcons,
          diffView,
          wrapMode,
          sidebarFiles: nav.viewMode,
          sidebarVisible,
          commitGraphLayout: commitGraph.layout,
          stashLayout: stashes.layout,
        }}
      />
    </box>
  )
}
