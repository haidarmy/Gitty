import type { ImageRenderProtocol, ScrollBoxRenderable } from "@opentui/core"
import type { RefObject } from "react"
import type { GitFileEntry } from "../../git/types"
import type { ConflictResolutionApi } from "../../hooks/useConflictResolution"
import type { Theme } from "../../theme"
import { ConflictInlineView } from "./ConflictInlineView"
import { ConflictNonMarkerView } from "./ConflictNonMarkerView"
import { ConflictThreeWayView } from "./ConflictThreeWayView"

export interface ConflictPaneProps {
  entry: GitFileEntry
  conflict: ConflictResolutionApi
  wrapMode: "none" | "char"
  effectiveDiffView: "split" | "unified"
  imageProtocol: ImageRenderProtocol
  theme: Theme
  focused: boolean
  scrollRef: RefObject<ScrollBoxRenderable | null>
}

export function ConflictPane({
  entry,
  conflict,
  wrapMode,
  effectiveDiffView,
  imageProtocol,
  theme,
  focused,
  scrollRef,
}: ConflictPaneProps) {
  const { conflictFile, loadingConflict, conflictError } = conflict

  if (loadingConflict && !conflictFile) {
    return (
      <box
        flexGrow={1}
        justifyContent="center"
        alignItems="center"
        padding={2}
        backgroundColor={theme.diffContextBg}
      >
        <text selectable={false} fg={theme.textMuted}>
          Loading merge conflict for {entry.path}…
        </text>
      </box>
    )
  }

  if (conflictError) {
    return (
      <box
        flexGrow={1}
        justifyContent="center"
        alignItems="center"
        padding={2}
        backgroundColor={theme.diffContextBg}
      >
        <text selectable={false} fg={theme.error}>
          Failed to load conflict: {conflictError}
        </text>
      </box>
    )
  }

  if (!conflictFile) {
    return (
      <box
        flexGrow={1}
        justifyContent="center"
        alignItems="center"
        padding={2}
        backgroundColor={theme.diffContextBg}
      >
        <text selectable={false} fg={theme.textMuted}>
          Inspecting conflict state for {entry.path}…
        </text>
      </box>
    )
  }

  const isNonMarkerConflict =
    conflictFile.binary ||
    !conflictFile.worktreeExists ||
    (!["UU", "AA"].includes(conflictFile.conflictCode) &&
      conflictFile.parsed.regions.length === 0)

  if (isNonMarkerConflict) {
    return (
      <ConflictNonMarkerView
        entry={entry}
        conflictFile={conflictFile}
        effectiveView={effectiveDiffView}
        imageProtocol={imageProtocol}
        theme={theme}
        focused={focused}
        scrollRef={scrollRef}
        onResolveNonMarker={(choice) => void conflict.resolveNonMarker(choice)}
        onStageResolved={() => void conflict.stageResolved(entry)}
      />
    )
  }

  if (conflict.effectiveConflictView === "three-way") {
    return (
      <ConflictThreeWayView
        entry={entry}
        conflictFile={conflictFile}
        activeIndex={conflict.conflictIndex}
        wrapMode={wrapMode}
        theme={theme}
        focused={focused}
        onResolveRegion={(idx, choice) => void conflict.resolveConflict(idx, choice)}
        onStageResolved={() => void conflict.stageResolved(entry)}
      />
    )
  }

  return (
    <ConflictInlineView
      entry={entry}
      conflictFile={conflictFile}
      activeIndex={conflict.conflictIndex}
      wrapMode={wrapMode}
      theme={theme}
      focused={focused}
      scrollRef={scrollRef}
      onSelectConflict={conflict.setConflictIndex}
      onResolveRegion={(idx, choice) => void conflict.resolveConflict(idx, choice)}
      onResolveAll={(choice) => void conflict.resolveAllConflicts(choice, entry)}
      onStageResolved={() => void conflict.stageResolved(entry)}
    />
  )
}
