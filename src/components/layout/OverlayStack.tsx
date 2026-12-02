import { CommandPaletteModal } from "../overlays/CommandPalette"
import type { CommandItem } from "../overlays/CommandPalette"
import { ChunkContextMenu, FileContextMenu, StashFileContextMenu } from "../overlays/ContextMenu"
import { DiscardConfirmModal } from "../overlays/DiscardConfirmModal"
import { RefPickerModal } from "../overlays/RefPickerModal"
import { RepoPickerModal } from "../overlays/RepoPickerModal"
import { ThemePickerModal } from "../overlays/ThemePickerModal"
import { StashActionModal } from "../overlays/StashActionModal"
import { StashDropConfirmModal } from "../overlays/StashDropConfirmModal"
import { StashPickerModal } from "../overlays/StashPickerModal"
import { StashRenameModal } from "../overlays/StashRenameModal"
import type { PickersApi } from "../../hooks/usePickers"
import type { WorkingActionsApi } from "../../hooks/useWorkingActions"
import type { WorkspaceReposApi } from "../../hooks/useWorkspaceRepos"
import type { OverlayState, SetOverlay } from "../../hooks/types"
import { CommitGraphOverlay } from "./CommitGraphOverlay"
import type { CommitGraphApi } from "../../hooks/useCommitGraph"
import type { StashesApi } from "../../hooks/useStashes"
import type { Theme } from "../../theme"
export interface OverlayStackProps {
  overlay: OverlayState
  setOverlay: SetOverlay
  theme: Theme
  termWidth: number
  termHeight: number
  hunkCount: number
  repoRoot: string
  pickers: PickersApi
  working: WorkingActionsApi
  workspace: WorkspaceReposApi
  stashes: StashesApi
  commitGraph: CommitGraphApi
}

export function OverlayStack({
  overlay,
  setOverlay,
  theme,
  termWidth,
  termHeight,
  hunkCount,
  repoRoot,
  pickers,
  working,
  workspace,
  stashes,
  commitGraph,
}: OverlayStackProps) {
  return (
    <>
      <CommitGraphOverlay
        overlay={overlay}
        setOverlay={setOverlay}
        commitGraph={commitGraph}
        theme={theme}
        termWidth={termWidth}
        termHeight={termHeight}
      />
      {overlay?.kind === "context-menu" ? (
        <FileContextMenu
          entry={overlay.entry}
          x={overlay.x}
          y={overlay.y}
          selectedIndex={overlay.selectedIndex}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          onHoverIndex={(index) =>
            setOverlay((prev) =>
              prev?.kind === "context-menu" ? { ...prev, selectedIndex: index } : prev,
            )
          }
          onSelectAction={(action) => working.handleContextMenuAction(overlay.entry, action)}
          onClose={() => setOverlay(null)}
        />
      ) : null}

      {overlay?.kind === "stash-file-context-menu" ? (
        <StashFileContextMenu
          entry={overlay.entry}
          x={overlay.x}
          y={overlay.y}
          selectedIndex={overlay.selectedIndex}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          onHoverIndex={(index) =>
            setOverlay((prev) =>
              prev?.kind === "stash-file-context-menu" ? { ...prev, selectedIndex: index } : prev,
            )
          }
          onSelectAction={(action) => {
            if (action === "apply-file") void stashes.applyStashFileChanges(overlay.entry)
            else working.handleContextMenuAction(overlay.entry, action)
          }}
          onClose={() => setOverlay(null)}
        />
      ) : null}

      {overlay?.kind === "chunk-menu" ? (
        <ChunkContextMenu
          entry={overlay.entry}
          chunk={overlay.chunk}
          totalChunks={Math.max(1, hunkCount)}
          x={overlay.x}
          y={overlay.y}
          selectedIndex={overlay.selectedIndex}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          onHoverIndex={(index) =>
            setOverlay((prev) =>
              prev?.kind === "chunk-menu" ? { ...prev, selectedIndex: index } : prev,
            )
          }
          onSelectAction={(action) =>
            void working.handleChunkMenuAction(overlay.entry, overlay.chunk, action)
          }
          onClose={() => setOverlay(null)}
        />
      ) : null}

      {overlay?.kind === "discard" ? (
        <DiscardConfirmModal
          entry={overlay.entry}
          chunk={overlay.chunk}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          onConfirm={() => void working.handleConfirmDiscard()}
          onCancel={() => setOverlay(null)}
        />
      ) : null}

      {overlay?.kind === "ref-picker" ? (
        <RefPickerModal
          options={pickers.refOptions}
          selectedIndex={pickers.refSelectedIndex}
          query={pickers.refQuery}
          loading={pickers.loadingRefs}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          onQueryChange={pickers.setRefQuery}
          onSelectOption={pickers.handleSelectRefOption}
          onHoverIndex={pickers.setRefSelectedIndex}
          onClose={() => setOverlay(null)}
        />
      ) : null}

      {overlay?.kind === "repo-picker" ? (
        <RepoPickerModal
          repos={pickers.filteredWorkspaceRepos}
          activeRoot={repoRoot}
          selectedIndex={pickers.repoSelectedIndex}
          query={pickers.repoQuery}
          loading={pickers.loadingRepos}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          onQueryChange={pickers.setRepoQuery}
          onSelectRepo={workspace.handleSelectRepo}
          onHoverIndex={pickers.setRepoSelectedIndex}
          onClose={() => setOverlay(null)}
        />
      ) : null}

      {overlay?.kind === "theme-picker" ? (
        <ThemePickerModal
          themes={pickers.filteredThemes}
          selectedIndex={pickers.themeSelectedIndex}
          activeThemeName={overlay.previousTheme}
          themeMode={pickers.themeMode}
          query={pickers.themeQuery}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          onQueryChange={pickers.handleThemeQueryChange}
          onSelectTheme={pickers.handleSelectTheme}
          onHoverIndex={pickers.setThemeSelectedIndex}
          onClose={() => {
            pickers.setThemeName(overlay.previousTheme)
            setOverlay(null)
          }}
        />
      ) : null}

      {overlay?.kind === "stash-picker" ? (
        <StashPickerModal
          rows={stashes.stashRows}
          selectedIndex={stashes.stashSelectedIndex}
          query={stashes.stashQuery}
          loading={stashes.loadingStashes}
          nerdIcons={pickers.nerdIcons}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          onQueryChange={(query) => {
            stashes.setStashQuery(query)
            stashes.setStashSelectedIndex(0)
          }}
          onSelectStash={stashes.openStashActions}
          onToggleStash={(stash) => void stashes.toggleStashExpanded(stash)}
          onToggleDir={stashes.toggleStashDir}
          onOpenFile={(stash, entry) => stashes.openStashFile(stash, entry, true)}
          onHoverIndex={stashes.setStashSelectedIndex}
          onClose={() => setOverlay(null)}
        />
      ) : null}

      {overlay?.kind === "stash-actions" ? (
        <StashActionModal
          stash={overlay.stash}
          actions={stashes.filteredActions}
          selectedIndex={stashes.actionSelectedIndex}
          query={stashes.actionQuery}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          onQueryChange={(query) => {
            stashes.setActionQuery(query)
            stashes.setActionSelectedIndex(0)
          }}
          onSelectAction={(id) => void stashes.runStashAction(overlay.stash, id)}
          onHoverIndex={stashes.setActionSelectedIndex}
          onClose={() => setOverlay({ kind: "stash-picker" })}
        />
      ) : null}

      {overlay?.kind === "stash-rename" ? (
        <StashRenameModal
          stash={overlay.stash}
          value={stashes.renameValue}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          onChange={stashes.setRenameValue}
          onSubmit={() => void stashes.submitRename()}
          onCancel={() => setOverlay({ kind: "stash-actions", stash: overlay.stash })}
        />
      ) : null}

      {overlay?.kind === "stash-drop" ? (
        <StashDropConfirmModal
          stash={overlay.stash}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          onConfirm={() => void stashes.confirmDrop()}
          onCancel={() => setOverlay({ kind: "stash-actions", stash: overlay.stash })}
        />
      ) : null}

      {overlay?.kind === "help" ? (
        <CommandPaletteModal
          commands={pickers.filteredCommands}
          selectedIndex={pickers.commandSelectedIndex}
          query={pickers.commandQuery}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          onQueryChange={(q) => {
            pickers.setCommandQuery(q)
            pickers.setCommandSelectedIndex(0)
          }}
          onHoverIndex={pickers.setCommandSelectedIndex}
          onSelectCommand={(cmd: CommandItem) => pickers.executeCommand(cmd.id)}
          onClose={() => setOverlay(null)}
        />
      ) : null}
    </>
  )
}
