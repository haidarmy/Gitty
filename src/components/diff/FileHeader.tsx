import { pathToFiletype } from "@opentui/core"
import { getFileIcon } from "../../icons"
import type { Theme } from "../../theme"
import { splitDirBase } from "./format"
import type { DiffHeaderInfo } from "./DiffPane"

export interface FileHeaderProps {
  info: DiffHeaderInfo
  theme: Theme
}

export function FileHeader({ info, theme }: FileHeaderProps) {
  const { entry, badge, focused } = info
  const parsedPath = entry ? splitDirBase(entry.path) : { dir: "", base: "" }
  const fileIcon = entry ? getFileIcon(entry.path, info.nerdIcons) : undefined
  const badgeColor =
    info.source.mode === "ref"
      ? theme.accent
      : entry?.section === "staged"
        ? theme.success
        : entry?.section === "untracked"
          ? theme.info
          : theme.primary
  const { hunkCount, hunkIndex, patch, source, imageProtocol } = info
  return (
    <box
      height={1}
      flexShrink={0}
      flexDirection="row"
      justifyContent="space-between"
      paddingLeft={1}
      paddingRight={1}
      backgroundColor={theme.backgroundElement}
    >
      <box flexDirection="row" gap={1}>
        <text selectable={false} fg={badgeColor}>
          <b>[{badge}]</b>
        </text>
        {entry ? (
          <text selectable={false}>
            {fileIcon?.glyph ? <span fg={fileIcon.color}>{fileIcon.glyph} </span> : null}
            {entry.oldPath ? <span fg={theme.textMuted}>{entry.oldPath} → </span> : null}
            {parsedPath.dir ? <span fg={theme.textMuted}>{parsedPath.dir}</span> : null}
            <b fg={focused ? theme.primary : theme.text}>{parsedPath.base}</b>
          </text>
        ) : (
          <text selectable={false} fg={theme.textMuted}>No file selected</text>
        )}
        {entry && !entry.binary ? (
          <text selectable={false}>
            <span fg={theme.diffAdded}>+{entry.additions}</span>{" "}
            <span fg={theme.diffRemoved}>-{entry.deletions}</span>
          </text>
        ) : null}
      </box>

      <box flexDirection="row" gap={1}>
        {hunkCount > 0 ? (
          <box flexDirection="row" gap={1}>
            <box flexDirection="row">
              <text selectable={false} fg={theme.primary} onMouseDown={() => info.onJumpHunk(-1)}>
                <b>[↑]</b>
              </text>
              <text selectable={false} fg={theme.info}>
                {" "}
                {Math.min(hunkCount, hunkIndex + 1)}/{hunkCount}{" "}
              </text>
              <text selectable={false} fg={theme.primary} onMouseDown={() => info.onJumpHunk(1)}>
                <b>[↓]</b>
              </text>
            </box>
            {source.mode === "working" && !patch?.truncated ? (
              <text
                selectable={false}
                fg={theme.primary}
                onMouseDown={(event) => {
                  event.stopPropagation()
                  info.onOpenChunkMenu(event.x, event.y + 1)
                }}
              >
                <b>[chunk ▾]</b>
              </text>
            ) : null}
          </box>
        ) : null}
        {source.mode === "ref" ? (
          <text selectable={false} fg={theme.accent} onMouseDown={info.onOpenRefPicker}>
            [{source.label}]
          </text>
        ) : null}
        {info.hasImageDiff ? (
          <text
            selectable={false}
            fg={theme.info}
            onMouseDown={(event) => {
              event.stopPropagation()
              info.cycleImageProtocol()
            }}
          >
            [img:{imageProtocol}]
          </text>
        ) : null}
        <text selectable={false} fg={theme.secondary} onMouseDown={info.onToggleView}>
          [{info.effectiveView}
          {info.view === "split" && !info.canSplit ? ":auto" : ""}]
        </text>
      </box>
    </box>
  )
}
