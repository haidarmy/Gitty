import type { ImageRenderProtocol } from "@opentui/core"
import type { DiffSource, GitFileEntry, PatchResult } from "../../git/types"
import type { ConflictResolutionApi } from "../../hooks/useConflictResolution"
import { getFileIcon } from "../../icons"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import { TextButton } from "../ui/TextButton"
import { ChunkStepper, chunkStepperWidth } from "./ChunkStepper"
import { DiffToolbar, hasToolbar } from "./DiffToolbar"
import { splitDirBase } from "./format"

export interface DiffHeaderInfo {
  entry: GitFileEntry | undefined
  patch: PatchResult | undefined
  source: DiffSource
  width: number
  compact: boolean
  hasPrevFile: boolean
  hasNextFile: boolean
  onSelectFile: (delta: 1 | -1) => void
  view: "split" | "unified"
  canSplit: boolean
  effectiveView: "split" | "unified"
  focused: boolean
  nerdIcons: boolean
  hunkIndex: number
  hunkCount: number
  hasImageDiff: boolean
  imageProtocol: ImageRenderProtocol
  cycleImageProtocol: () => void
  onToggleView: () => void
  onOpenRefPicker: () => void
  onOpenStashPicker?: () => void
  onJumpHunk: (delta: 1 | -1) => void
  conflict?: ConflictResolutionApi
}

export interface FileHeaderProps {
  info: DiffHeaderInfo
  theme: Theme
}

/** Arrows around the centered file name, then the toolbar. */
export function FileHeader({ info, theme }: FileHeaderProps) {
  const { entry, compact, width } = info
  const fileIcon = entry ? getFileIcon(entry.path, info.nerdIcons) : undefined
  const counts = entry && !entry.binary ? `+${entry.additions} -${entry.deletions}` : ""
  const isConflict = info.source.mode === "working" && entry?.section === "conflicts"
  // Conflicts step through conflicts; everything else steps through chunks.
  const stepCount = isConflict ? (info.conflict?.conflictCount ?? 0) : info.hunkCount
  const onStep = isConflict ? (delta: 1 | -1) => info.conflict?.jumpConflict(delta) : info.onJumpHunk
  const stepIndex = isConflict ? (info.conflict?.conflictIndex ?? 0) : info.hunkIndex
  // A single chunk leaves nothing to step between.
  const showStepper = Boolean(entry) && stepCount > 1
  // Both sides are as wide as the right one (chunk stepper and the file arrow), so the name sits in the middle.
  // Narrow panes keep only the arrows.
  const labeled = width >= 80
  const stepGap = labeled ? 4 : 1
  const prevText = labeled ? "← prev" : "←  "
  const nextText = labeled ? "next →" : "  →"
  const sideCols = prevText.length + (showStepper ? chunkStepperWidth(stepCount, !labeled) + stepGap : 0)
  const free = width - 4 - 2 * sideCols - (fileIcon?.glyph ? 2 : 0) - (counts ? counts.length + 1 : 0)
  // A long path is shortened well before it reaches the arrows.
  const room = Math.max(8, Math.min(free, Math.floor(width * 0.5)))
  const fullPath = entry ? `${entry.oldPath ? `${entry.oldPath} → ` : ""}${entry.path}` : ""
  const path = splitDirBase(truncateMiddle(fullPath, room))

  return (
    <box
      flexShrink={0}
      flexDirection="column"
      paddingTop={compact ? 0 : 1}
      paddingBottom={compact ? 0 : 1}
      paddingLeft={2}
      paddingRight={2}
      backgroundColor={theme.background}
    >
      <box height={1} flexShrink={0} flexDirection="row">
        <box width={sideCols} flexShrink={0} flexDirection="row">
          <TextButton theme={theme} fg={theme.text} disabled={!info.hasPrevFile} onPress={() => info.onSelectFile(-1)}>
            {prevText}
          </TextButton>
        </box>
        <box flexGrow={1} minWidth={0} flexDirection="row" justifyContent="center">
          {entry ? (
            <text selectable={false} wrapMode="none">
              {fileIcon?.glyph ? <span fg={fileIcon.color}>{fileIcon.glyph} </span> : null}
              <span fg={theme.textMuted}>{path.dir}</span>
              <b fg={info.focused ? theme.primary : theme.text}>{path.base}</b>
              {counts ? (
                <>
                  <span fg={theme.diffAdded}>{` +${entry.additions}`}</span>
                  <span fg={theme.diffRemoved}>{` -${entry.deletions}`}</span>
                </>
              ) : null}
            </text>
          ) : (
            <text selectable={false} fg={theme.textMuted}>No file selected</text>
          )}
        </box>
        <box width={sideCols} flexShrink={0} flexDirection="row" justifyContent="flex-end" gap={stepGap}>
          {showStepper ? (
            <ChunkStepper
              theme={theme}
              index={stepIndex}
              count={stepCount}
              nerdIcons={info.nerdIcons}
              fg={isConflict ? theme.warning : theme.textMuted}
              onStep={onStep}
              compact={!labeled}
            />
          ) : null}
          <TextButton theme={theme} fg={theme.text} disabled={!info.hasNextFile} onPress={() => info.onSelectFile(1)}>
            {nextText}
          </TextButton>
        </box>
      </box>
      {hasToolbar(info) ? <DiffToolbar info={info} theme={theme} /> : null}
    </box>
  )
}
