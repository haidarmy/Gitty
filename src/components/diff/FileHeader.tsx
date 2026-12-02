import type { ImageRenderProtocol } from "@opentui/core"
import type { DiffSource, GitFileEntry, PatchResult } from "../../git/types"
import type { ConflictResolutionApi } from "../../hooks/useConflictResolution"
import { getFileIcon } from "../../icons"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import { TextButton } from "../ui/TextButton"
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
  const stepCols = stepCount > 0 ? 4 : 0
  // Side padding, both file arrows with a gap each, the icon, the counts and the chunk arrows.
  const room = Math.max(8, width - 4 - 6 - (fileIcon?.glyph ? 2 : 0) - (counts ? counts.length + 1 : 0) - stepCols)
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
      <box height={1} flexShrink={0} flexDirection="row" justifyContent="space-between">
        <TextButton theme={theme} fg={theme.text} disabled={!info.hasPrevFile} onPress={() => info.onSelectFile(-1)}>
          {"←  "}
        </TextButton>
        {entry ? (
          <box flexDirection="row" flexShrink={0} gap={2}>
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
          {stepCount > 0 ? (
            <box flexDirection="row" gap={1}>
              <TextButton theme={theme} onPress={() => onStep(-1)}>↑</TextButton>
              <TextButton theme={theme} onPress={() => onStep(1)}>↓</TextButton>
            </box>
          ) : null}
          </box>
        ) : (
          <text selectable={false} fg={theme.textMuted}>No file selected</text>
        )}
        <TextButton theme={theme} fg={theme.text} disabled={!info.hasNextFile} onPress={() => info.onSelectFile(1)}>
          {"  →"}
        </TextButton>
      </box>
      {hasToolbar(info) ? <DiffToolbar info={info} theme={theme} /> : null}
    </box>
  )
}
