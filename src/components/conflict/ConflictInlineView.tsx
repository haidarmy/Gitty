import type { ScrollBoxRenderable } from "@opentui/core"
import type { RefObject } from "react"
import type { LoadedConflictFile } from "../../git/conflicts"
import { MAX_PATCH_LINES } from "../../git/patch"
import type { GitFileEntry } from "../../git/types"
import type { Theme } from "../../theme"
import { KeyHint } from "../ui/KeyHint"
import type { ConflictChoice } from "../../tree/conflicts"
import { ScrollIndicator } from "../ui/ScrollIndicator"
import { ConflictBlock, formatConflictLineNo } from "./ConflictBlock"

export interface ConflictInlineViewProps {
  entry: GitFileEntry
  conflictFile: LoadedConflictFile
  activeIndex: number
  wrapMode: "none" | "char"
  theme: Theme
  focused: boolean
  scrollRef: RefObject<ScrollBoxRenderable | null>
  onSelectConflict: (index: number) => void
  onResolveRegion: (regionIndex: number, choice: ConflictChoice) => void
  onResolveAll: (choice: ConflictChoice) => void
  onStageResolved: () => void
}



export function ConflictInlineView({
  entry,
  conflictFile,
  activeIndex,
  wrapMode,
  theme,
  focused,
  scrollRef,
  onSelectConflict,
  onResolveRegion,
  onResolveAll,
  onStageResolved,
}: ConflictInlineViewProps) {
  const { parsed } = conflictFile
  const total = parsed.regions.length

  return (
    <box flexGrow={1} minHeight={0} flexDirection="column">
      <box
        height={1}
        flexShrink={0}
        paddingLeft={2}
        paddingRight={2}
        flexDirection="row"
        justifyContent="space-between"
        backgroundColor={theme.backgroundElement}
      >
        {total === 0 ? (
          <>
            <text selectable={false} fg={theme.success}>
              <b>✓ All conflicts resolved in {entry.path}</b>
            </text>
            <KeyHint theme={theme} keyName="s" label="stage resolved" fg={theme.primary} onPress={() => onStageResolved()} />
          </>
        ) : (
          <>
            <text selectable={false} fg={theme.warning}>
              <b>
                {total} conflict{total === 1 ? "" : "s"}
              </b>
            </text>
            <box flexDirection="row" flexShrink={0} gap={2}>
              <text selectable={false} fg={theme.textMuted}>use for all</text>
              <KeyHint theme={theme} keyName="current" label="" fg={theme.diffAdded} onPress={() => onResolveAll("current")} />
              <KeyHint theme={theme} keyName="incoming" label="" fg={theme.secondary} onPress={() => onResolveAll("incoming")} />
              <KeyHint theme={theme} keyName="both" label="" fg={theme.accent} onPress={() => onResolveAll("both")} />
            </box>
          </>
        )}
      </box>

      {conflictFile.truncated ? (
        <box height={1} flexShrink={0} paddingLeft={1} backgroundColor={theme.backgroundActive}>
          <text selectable={false} fg={theme.warning}>
            Preview capped at {MAX_PATCH_LINES} of {conflictFile.totalLines} lines
          </text>
        </box>
      ) : null}

      <box flexGrow={1} minHeight={0} position="relative">
        <scrollbox
          ref={scrollRef}
          flexGrow={1}
          minHeight={0}
          scrollY
          scrollX={wrapMode === "none"}
          verticalScrollbarOptions={{ visible: false }}
          horizontalScrollbarOptions={{ visible: false }}
          backgroundColor={theme.background}
        >
          {parsed.segments.map((seg, sIdx) =>
            seg.kind === "common" ? (
              seg.lines.slice(0, MAX_PATCH_LINES).map((line, lIdx) => (
                <box key={`com-${sIdx}-${lIdx}`} height={1} paddingLeft={1}>
                  <text>
                    <span fg={theme.diffLineNumber}>
                      {formatConflictLineNo(seg.startLine + lIdx + 1)}{" "}
                    </span>
                    <span fg={theme.text}>  {line}</span>
                  </text>
                </box>
              ))
            ) : (
              <ConflictBlock
                key={`conf-${seg.region.index}`}
                region={seg.region}
                total={total}
                isActive={seg.region.index === activeIndex}
                theme={theme}
                onSelect={() => onSelectConflict(seg.region.index)}
                onResolve={(choice) => onResolveRegion(seg.region.index, choice)}
              />
            ),
          )}
        </scrollbox>
        <ScrollIndicator scrollRef={scrollRef} theme={theme} active={focused} />
      </box>
    </box>
  )
}
