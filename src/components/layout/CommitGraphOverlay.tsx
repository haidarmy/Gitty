import type { CommitGraphApi } from "../../hooks/useCommitGraph"
import type { OverlayState, SetOverlay } from "../../hooks/types"
import type { Theme } from "../../theme"
import { CommitActionConfirmModal } from "../overlays/CommitActionConfirmModal"
import { CommitGraphContextMenu } from "../overlays/CommitGraphContextMenu"
import { CommitGraphModal } from "../overlays/CommitGraphModal"

export interface CommitGraphOverlayProps {
  overlay: OverlayState
  setOverlay: SetOverlay
  commitGraph: CommitGraphApi
  theme: Theme
  nerdIcons: boolean
  termWidth: number
  termHeight: number
}

export function CommitGraphOverlay({
  overlay,
  setOverlay,
  commitGraph,
  theme,
  nerdIcons,
  termWidth,
  termHeight,
}: CommitGraphOverlayProps) {
  if (overlay?.kind === "commit-graph") {
    return <CommitGraphModal graph={commitGraph} nerdIcons={nerdIcons} theme={theme} termWidth={termWidth} termHeight={termHeight} />
  }

  if (overlay?.kind === "commit-graph-confirm") {
    return (
      <CommitActionConfirmModal
        commit={overlay.commit}
        action={overlay.action}
        termWidth={termWidth}
        termHeight={termHeight}
        theme={theme}
        choice={overlay.choice ?? "confirm"}
        onConfirm={() => void commitGraph.confirmAction(overlay.commit, overlay.action)}
        onCancel={commitGraph.backToGraph}
      />
    )
  }

  if (overlay?.kind === "commit-graph-menu") {
    return (
      <CommitGraphContextMenu
        commit={overlay.commit}
        x={overlay.x}
        y={overlay.y}
        selectedIndex={overlay.selectedIndex}
        termWidth={termWidth}
        termHeight={termHeight}
        theme={theme} nerdIcons={nerdIcons}
        onHoverIndex={(selectedIndex) => setOverlay((prev) =>
          prev?.kind === "commit-graph-menu" ? { ...prev, selectedIndex } : prev,
        )}
        onSelectAction={(action) => commitGraph.requestAction(overlay.commit, action)}
        onClose={commitGraph.backToGraph}
      />
    )
  }

  return null
}
