import type { Theme } from "../../theme"
import { TextButton } from "../ui/TextButton"
import type { DiffHeaderInfo } from "./FileHeader"

export interface DiffToolbarProps {
  info: DiffHeaderInfo
  theme: Theme
}

/** Whether the toolbar row has anything to show: conflict tools or image options. */
export function hasToolbar(info: DiffHeaderInfo): boolean {
  const isConflict = info.source.mode === "working" && info.entry?.section === "conflicts"
  return (isConflict && info.conflict !== undefined) || info.hasImageDiff
}

function ConflictTools({ info, theme }: DiffToolbarProps) {
  const { conflict, entry } = info
  if (!conflict) return null
  if (conflict.conflictCount > 0) {
    return <text selectable={false} flexShrink={0} fg={theme.warning}>{`${conflict.conflictCount} left`}</text>
  }
  if (!conflict.conflictFile) return null
  return (
    <>
      <text selectable={false} fg={theme.success}>resolved</text>
      <TextButton theme={theme} fg={theme.primary} onPress={() => entry && void conflict.stageResolved(entry)}>stage</TextButton>
    </>
  )
}

/** One dim row under the file name, shown only when there is something to say. */
export function DiffToolbar({ info, theme }: DiffToolbarProps) {
  const { entry, source, conflict } = info
  const isConflict = source.mode === "working" && entry?.section === "conflicts"
  return (
    <box height={1} flexShrink={0} flexDirection="row" justifyContent="space-between">
      <box flexDirection="row" gap={2} minWidth={0} overflow="hidden">
        {isConflict ? <ConflictTools info={info} theme={theme} /> : null}
      </box>
      <box flexDirection="row" flexShrink={0} gap={2}>
        {info.hasImageDiff ? (
          <TextButton
            theme={theme}
            onPress={(event) => {
              event.stopPropagation()
              info.cycleImageProtocol()
            }}
          >
            {`image ${info.imageProtocol}`}
          </TextButton>
        ) : null}
        {isConflict && conflict ? (
          <TextButton theme={theme} onPress={() => conflict.toggleConflictView()}>
            {`${conflict.effectiveConflictView === "three-way" ? "3-way" : "inline"}${conflict.conflictView === "three-way" && !conflict.canThreeWay ? " (auto)" : ""}`}
          </TextButton>
        ) : null}
      </box>
    </box>
  )
}
