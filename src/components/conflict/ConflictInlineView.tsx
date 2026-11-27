import type { ScrollBoxRenderable } from "@opentui/core"
import type { RefObject } from "react"
import type { LoadedConflictFile } from "../../git/conflicts"
import { MAX_PATCH_LINES } from "../../git/patch"
import type { GitFileEntry } from "../../git/types"
import type { Theme } from "../../theme"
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
        paddingLeft={1}
        paddingRight={1}
        flexDirection="row"
        justifyContent="space-between"
        backgroundColor={theme.backgroundElement}
      >
        {total === 0 ? (
          <>
            <text selectable={false} fg={theme.success}>
              <b>✓ All conflicts resolved in {entry.path}</b>
            </text>
            <text
              selectable={false}
              fg={theme.primary}
              onMouseDown={(e) => {
                e.stopPropagation()
                onStageResolved()
              }}
            >
              <b>[Stage Resolved (s)]</b>
            </text>
          </>
        ) : (
          <>
            <text selectable={false} fg={theme.warning}>
              <b>
                {total} conflict{total === 1 ? "" : "s"}
              </b>{" "}
              <span fg={theme.textMuted}>(1:current 2:incoming 3:both ]/[ jump v:3-way)</span>
            </text>
            <box flexDirection="row" gap={2}>
              <text
                selectable={false}
                fg={theme.diffAdded}
                onMouseDown={(e) => {
                  e.stopPropagation()
                  onResolveAll("current")
                }}
              >
                <b>[All Current]</b>
              </text>
              <text
                selectable={false}
                fg={theme.secondary}
                onMouseDown={(e) => {
                  e.stopPropagation()
                  onResolveAll("incoming")
                }}
              >
                <b>[All Incoming]</b>
              </text>
              <text
                selectable={false}
                fg={theme.accent}
                onMouseDown={(e) => {
                  e.stopPropagation()
                  onResolveAll("both")
                }}
              >
                <b>[All Both]</b>
              </text>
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
          backgroundColor={theme.diffContextBg}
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
