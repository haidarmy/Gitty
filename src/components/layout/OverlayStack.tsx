import { SettingsModal, SETTINGS_SUPPORT_NERD } from "../overlays/SettingsModal"
import { runSetting } from "../../keyboard/settings"
import type { SettingValues } from "../../tree/settings"
import { CommandPaletteModal } from "../overlays/CommandPalette"
import type { CommandItem } from "../overlays/CommandPalette"
import { ChunkContextMenu, FileContextMenu, StashFileContextMenu } from "../overlays/ContextMenu"
import { DiscardConfirmModal } from "../overlays/DiscardConfirmModal"
import { BranchPickerModal } from "../overlays/BranchPickerModal"
import type { BranchPickerApi } from "../../hooks/useBranchPicker"
import { RefPickerModal } from "../overlays/RefPickerModal"
import { RepoPickerModal } from "../overlays/RepoPickerModal"
import { ThemePickerModal } from "../overlays/ThemePickerModal"
import { StashContextMenu } from "../overlays/StashContextMenu"
import { STASH_ACTION_ITEMS } from "../../hooks/useStashes"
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
  branches: BranchPickerApi
  commitGraph: CommitGraphApi
  settingValues: SettingValues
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
  branches,
  commitGraph,
  settingValues,
}: OverlayStackProps) {
  return (
    <>
      <CommitGraphOverlay
        overlay={overlay}
        setOverlay={setOverlay}
        commitGraph={commitGraph}
        theme={theme} nerdIcons={pickers.nerdIcons}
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
          theme={theme} nerdIcons={pickers.nerdIcons}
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
          theme={theme} nerdIcons={pickers.nerdIcons}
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
          theme={theme} nerdIcons={pickers.nerdIcons}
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
          entries={overlay.entries}
          entry={overlay.entry}
          chunk={overlay.chunk}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          choice={overlay.choice ?? "confirm"}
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

      {overlay?.kind === "branch-picker" ? (
        <BranchPickerModal api={branches} termWidth={termWidth} termHeight={termHeight} theme={theme}
          onClose={() => setOverlay(null)} />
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
          stashes={stashes}
          nerdIcons={pickers.nerdIcons}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
        />
      ) : null}

      {overlay?.kind === "stash-menu" ? (
        <StashContextMenu
          stash={overlay.stash}
          actions={STASH_ACTION_ITEMS}
          x={overlay.x}
          y={overlay.y}
          selectedIndex={overlay.selectedIndex}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme} nerdIcons={pickers.nerdIcons}
          onHoverIndex={(index) =>
            setOverlay((prev) => (prev?.kind === "stash-menu" ? { ...prev, selectedIndex: index } : prev))
          }
          onSelectAction={(id) => void stashes.runStashAction(overlay.stash, id)}
          onClose={stashes.backToStashes}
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
          onCancel={stashes.backToStashes}
        />
      ) : null}

      {overlay?.kind === "stash-drop" ? (
        <StashDropConfirmModal
          stash={overlay.stash}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          choice={overlay.choice ?? "confirm"}
          onConfirm={() => void stashes.confirmDrop()}
          onCancel={stashes.backToStashes}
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

      {overlay?.kind === "settings" ? (
        <SettingsModal
          query={overlay.query}
          selectedIndex={overlay.selectedIndex}
          values={settingValues}
          supportsNerdFonts={SETTINGS_SUPPORT_NERD}
          termWidth={termWidth}
          termHeight={termHeight}
          theme={theme}
          onQueryChange={(query) => setOverlay({ kind: "settings", query, selectedIndex: 0 })}
          onHoverIndex={(selectedIndex) =>
            setOverlay((prev) => (prev?.kind === "settings" ? { ...prev, selectedIndex } : prev))
          }
          onSelect={(item) => runSetting(pickers.executeCommand, setOverlay, overlay, item.id)}
          onClose={() => setOverlay({ kind: "help" })}
        />
      ) : null}
    </>
  )
}
