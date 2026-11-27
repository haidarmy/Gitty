import type { ScrollBoxRenderable } from "@opentui/core"
import { useEffect, useMemo, useRef } from "react"
import type { LoadedConflictFile } from "../../git/conflicts"
import { MAX_PATCH_LINES } from "../../git/patch"
import type { GitFileEntry } from "../../git/types"
import type { Theme } from "../../theme"
import type { ConflictChoice } from "../../tree/conflicts"
import { ScrollIndicator } from "../ui/ScrollIndicator"

export interface ConflictThreeWayViewProps {
  entry: GitFileEntry
  conflictFile: LoadedConflictFile
  activeIndex: number
  wrapMode: "none" | "char"
  theme: Theme
  focused: boolean
  onResolveRegion: (regionIndex: number, choice: ConflictChoice) => void
  onStageResolved: () => void
}

function formatLineNo(lineNo: number): string {
  return String(lineNo).padStart(4, " ")
}

function isMarkerLine(line: string): boolean {
  return (
    line.startsWith("<<<<<<<") ||
    line.startsWith("|||||||") ||
    line === "=======" ||
    line.startsWith(">>>>>>>")
  )
}

export function ConflictThreeWayView({
  entry,
  conflictFile,
  activeIndex,
  wrapMode,
  theme,
  focused,
  onResolveRegion,
  onStageResolved,
}: ConflictThreeWayViewProps) {
  const incomingRef = useRef<ScrollBoxRenderable | null>(null)
  const currentRef = useRef<ScrollBoxRenderable | null>(null)
  const resultRef = useRef<ScrollBoxRenderable | null>(null)

  const { parsed, stages } = conflictFile
  const remaining = parsed.regions.length
  const activeRegion = parsed.regions[activeIndex] ?? parsed.regions[0]
  const incomingLabel = activeRegion?.incomingLabel ?? "Incoming"
  const currentLabel = activeRegion?.currentLabel ?? "HEAD"

  const incomingLines = useMemo(() => {
    const raw = stages.incomingText ?? conflictFile.worktreeText
    return raw.split(/\r?\n/).slice(0, MAX_PATCH_LINES)
  }, [stages.incomingText, conflictFile.worktreeText])

  const currentLines = useMemo(() => {
    const raw = stages.currentText ?? conflictFile.worktreeText
    return raw.split(/\r?\n/).slice(0, MAX_PATCH_LINES)
  }, [stages.currentText, conflictFile.worktreeText])

  const resultLines = useMemo(
    () => parsed.lines.slice(0, MAX_PATCH_LINES),
    [parsed.lines],
  )

  useEffect(() => {
    if (!activeRegion) return
    const targetRow = Math.max(0, activeRegion.startLine - 2)
    resultRef.current?.scrollTo(targetRow)
    incomingRef.current?.scrollTo(targetRow)
    currentRef.current?.scrollTo(targetRow)
  }, [activeIndex, activeRegion])

  return (
    <box flexGrow={1} minHeight={0} flexDirection="column" gap={0}>
      <box height="45%" flexShrink={0} flexDirection="row" gap={1}>
        <box
          flexGrow={1}
          flexBasis={0}
          minWidth={0}
          minHeight={0}
          flexDirection="column"
          border={true}
          borderStyle="single"
          borderColor={theme.secondary}
          backgroundColor={theme.backgroundPanel}
        >
          <box
            height={1}
            flexShrink={0}
            paddingLeft={1}
            paddingRight={1}
            flexDirection="row"
            justifyContent="space-between"
            backgroundColor={theme.backgroundElement}
          >
            <text selectable={false} fg={theme.secondary}>
              <b>Incoming ({incomingLabel})</b>
            </text>
            {activeRegion ? (
              <text
                selectable={false}
                fg={theme.secondary}
                onMouseDown={(event) => {
                  event.stopPropagation()
                  onResolveRegion(activeRegion.index, "incoming")
                }}
              >
                <b>[2: Accept Incoming]</b>
              </text>
            ) : null}
          </box>
          <box flexGrow={1} minHeight={0} position="relative">
            <scrollbox
              ref={incomingRef}
              flexGrow={1}
              minHeight={0}
              scrollY
              scrollX={wrapMode === "none"}
              verticalScrollbarOptions={{ visible: false }}
              horizontalScrollbarOptions={{ visible: false }}
              backgroundColor={theme.diffContextBg}
            >
              {incomingLines.map((line, idx) => (
                <box key={`inc-${idx}`} height={1} paddingLeft={1}>
                  <text>
                    <span fg={theme.diffLineNumber}>{formatLineNo(idx + 1)} </span>
                    <span fg={theme.text}>{line}</span>
                  </text>
                </box>
              ))}
            </scrollbox>
            <ScrollIndicator scrollRef={incomingRef} theme={theme} active={focused} />
          </box>
        </box>

        <box
          flexGrow={1}
          flexBasis={0}
          minWidth={0}
          minHeight={0}
          flexDirection="column"
          border={true}
          borderStyle="single"
          borderColor={theme.diffAdded}
          backgroundColor={theme.backgroundPanel}
        >
          <box
            height={1}
            flexShrink={0}
            paddingLeft={1}
            paddingRight={1}
            flexDirection="row"
            justifyContent="space-between"
            backgroundColor={theme.backgroundElement}
          >
            <text selectable={false} fg={theme.diffAdded}>
              <b>Current ({currentLabel})</b>
            </text>
            {activeRegion ? (
              <text
                selectable={false}
                fg={theme.diffAdded}
                onMouseDown={(event) => {
                  event.stopPropagation()
                  onResolveRegion(activeRegion.index, "current")
                }}
              >
                <b>[1: Accept Current]</b>
              </text>
            ) : null}
          </box>
          <box flexGrow={1} minHeight={0} position="relative">
            <scrollbox
              ref={currentRef}
              flexGrow={1}
              minHeight={0}
              scrollY
              scrollX={wrapMode === "none"}
              verticalScrollbarOptions={{ visible: false }}
              horizontalScrollbarOptions={{ visible: false }}
              backgroundColor={theme.diffContextBg}
            >
              {currentLines.map((line, idx) => (
                <box key={`cur-${idx}`} height={1} paddingLeft={1}>
                  <text>
                    <span fg={theme.diffLineNumber}>{formatLineNo(idx + 1)} </span>
                    <span fg={theme.text}>{line}</span>
                  </text>
                </box>
              ))}
            </scrollbox>
            <ScrollIndicator scrollRef={currentRef} theme={theme} active={focused} />
          </box>
        </box>
      </box>

      <box
        flexGrow={1}
        minHeight={0}
        flexDirection="column"
        border={true}
        borderStyle="single"
        borderColor={focused ? theme.borderActive : theme.borderSubtle}
        backgroundColor={theme.backgroundPanel}
      >
        <box
          height={1}
          flexShrink={0}
          paddingLeft={1}
          paddingRight={1}
          flexDirection="row"
          justifyContent="space-between"
          backgroundColor={theme.backgroundElement}
        >
          <text selectable={false} fg={theme.primary}>
            <b>
              Result ({entry.path} — {remaining > 0 ? `${remaining} left` : "resolved"})
            </b>
          </text>
          {activeRegion ? (
            <text
              selectable={false}
              fg={theme.accent}
              onMouseDown={(event) => {
                event.stopPropagation()
                onResolveRegion(activeRegion.index, "both")
              }}
            >
              <b>[3: Accept Both]</b>
            </text>
          ) : (
            <text
              selectable={false}
              fg={theme.primary}
              onMouseDown={(event) => {
                event.stopPropagation()
                onStageResolved()
              }}
            >
              <b>[s: Stage Resolved]</b>
            </text>
          )}
        </box>
        <box flexGrow={1} minHeight={0} position="relative">
          <scrollbox
            ref={resultRef}
            flexGrow={1}
            minHeight={0}
            scrollY
            scrollX={wrapMode === "none"}
            verticalScrollbarOptions={{ visible: false }}
            horizontalScrollbarOptions={{ visible: false }}
            backgroundColor={theme.diffContextBg}
          >
            {resultLines.map((line, idx) => {
              const marker = isMarkerLine(line)
              return (
                <box
                  key={`res-${idx}`}
                  height={1}
                  paddingLeft={1}
                  backgroundColor={marker ? theme.diffRemovedBg : theme.diffContextBg}
                >
                  <text>
                    <span fg={theme.diffLineNumber}>{formatLineNo(idx + 1)} </span>
                    <span fg={marker ? theme.error : theme.text}>{line}</span>
                  </text>
                </box>
              )
            })}
          </scrollbox>
          <ScrollIndicator scrollRef={resultRef} theme={theme} active={focused} />
        </box>
      </box>
    </box>
  )
}
