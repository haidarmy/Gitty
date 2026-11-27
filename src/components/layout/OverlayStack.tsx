import { CommandPaletteModal } from "../overlays/CommandPalette"
import type { CommandItem } from "../overlays/CommandPalette"
import { ChunkContextMenu, FileContextMenu } from "../overlays/ContextMenu"
import { DiscardConfirmModal } from "../overlays/DiscardConfirmModal"
import { RefPickerModal } from "../overlays/RefPickerModal"
import { RepoPickerModal } from "../overlays/RepoPickerModal"
import { ThemePickerModal } from "../overlays/ThemePickerModal"
import type { OverlayState, SetOverlay } from "../../hooks/types"
import type { PickersApi } from "../../hooks/usePickers"
import type { WorkingActionsApi } from "../../hooks/useWorkingActions"
import type { WorkspaceReposApi } from "../../hooks/useWorkspaceRepos"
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
}: OverlayStackProps) {
  return (
    <>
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
