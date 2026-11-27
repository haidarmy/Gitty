import type { ImageRenderProtocol, ScrollBoxRenderable } from "@opentui/core"
import { useEffect, useState, type RefObject } from "react"
import type { LoadedConflictFile } from "../../git/conflicts"
import { MAX_PATCH_LINES } from "../../git/patch"
import type { GitFileEntry } from "../../git/types"
import type { NonMarkerChoice } from "../../hooks/useConflictResolution"
import type { Theme } from "../../theme"
import { ImageDiffPanel } from "../diff/ImageDiffPanel"
import { ScrollIndicator } from "../ui/ScrollIndicator"

export interface ConflictNonMarkerViewProps {
  entry: GitFileEntry
  conflictFile: LoadedConflictFile
  effectiveView: "split" | "unified"
  imageProtocol: ImageRenderProtocol
  theme: Theme
  focused: boolean
  scrollRef: RefObject<ScrollBoxRenderable | null>
  onResolveNonMarker: (choice: NonMarkerChoice) => void
  onStageResolved: () => void
}

const CODE_DESCRIPTIONS: Record<string, string> = {
  DU: "Deleted in HEAD, modified in Incoming",
  UD: "Modified in HEAD, deleted in Incoming",
  DD: "Deleted on both branches",
  AU: "Added in HEAD only",
  UA: "Added in Incoming only",
  AA: "Added on both branches",
  UU: "Modified on both branches",
}

export function ConflictNonMarkerView({
  entry,
  conflictFile,
  effectiveView,
  imageProtocol,
  theme,
  focused,
  scrollRef,
  onResolveNonMarker,
  onStageResolved,
}: ConflictNonMarkerViewProps) {
  const { stages, conflictCode, worktreeExists, binary } = conflictFile
  const imageDiff = stages.imageDiff
  const [imageErrors, setImageErrors] = useState<{ before?: string; after?: string }>({})

  useEffect(() => {
    setImageErrors({})
  }, [imageDiff])

  const desc = CODE_DESCRIPTIONS[conflictCode] ?? `Unmerged (${conflictCode})`

  return (
    <box flexGrow={1} minHeight={0} flexDirection="column">
      <box
        height={1}
        flexShrink={0}
        paddingLeft={1}
        paddingRight={1}
        backgroundColor={theme.backgroundElement}
      >
        <text selectable={false} fg={theme.warning}>
          <b>[{conflictCode}]</b> <span fg={theme.text}>{desc}</span>
        </text>
      </box>
      <box
        height={1}
        flexShrink={0}
        paddingLeft={1}
        paddingRight={1}
        flexDirection="row"
        gap={2}
        backgroundColor={theme.backgroundPanel}
      >
        <text
          selectable={false}
          fg={theme.diffAdded}
          onMouseDown={(event) => {
            event.stopPropagation()
            onResolveNonMarker("current")
          }}
        >
          <b>{stages.hasCurrent ? "[1: Keep Current]" : "[1: Delete (Current)]"}</b>
        </text>
        <text
          selectable={false}
          fg={theme.secondary}
          onMouseDown={(event) => {
            event.stopPropagation()
            onResolveNonMarker("incoming")
          }}
        >
          <b>{stages.hasIncoming ? "[2: Take Incoming]" : "[2: Delete (Incoming)]"}</b>
        </text>
        <text
          selectable={false}
          fg={theme.error}
          onMouseDown={(event) => {
            event.stopPropagation()
            onResolveNonMarker("delete")
          }}
        >
          <b>[3: Delete File]</b>
        </text>
        {stages.hasBase ? (
          <text
            selectable={false}
            fg={theme.info}
            onMouseDown={(event) => {
              event.stopPropagation()
              onResolveNonMarker("base")
            }}
          >
            <b>[4: Restore Base]</b>
          </text>
        ) : null}
        {worktreeExists ? (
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
        ) : null}
      </box>

      {imageDiff && (imageDiff.before || imageDiff.after) ? (
        <box
          flexGrow={1}
          minHeight={0}
          flexDirection={
            imageDiff.before && imageDiff.after && effectiveView === "split" ? "row" : "column"
          }
          padding={1}
          gap={1}
          backgroundColor={theme.diffContextBg}
        >
          {imageDiff.before ? (
            <ImageDiffPanel
              label="CURRENT (HEAD)"
              side={imageDiff.before}
              accentColor={theme.diffAdded}
              protocol={imageProtocol}
              theme={theme}
              renderError={imageErrors.before}
              onRenderError={(msg) => setImageErrors((prev) => ({ ...prev, before: msg }))}
            />
          ) : null}
          {imageDiff.after ? (
            <ImageDiffPanel
              label="INCOMING"
              side={imageDiff.after}
              deltaBytes={
                imageDiff.before ? imageDiff.after.byteSize - imageDiff.before.byteSize : undefined
              }
              accentColor={theme.secondary}
              protocol={imageProtocol}
              theme={theme}
              renderError={imageErrors.after}
              onRenderError={(msg) => setImageErrors((prev) => ({ ...prev, after: msg }))}
            />
          ) : null}
        </box>
      ) : !worktreeExists ? (
        <box
          flexGrow={1}
          justifyContent="center"
          alignItems="center"
          padding={2}
          backgroundColor={theme.diffContextBg}
        >
          <text selectable={false} fg={theme.textMuted}>
            {entry.path} is deleted in working tree ({conflictCode}) — choose 1/2/3 above to resolve
          </text>
        </box>
      ) : binary ? (
        <box
          flexGrow={1}
          justifyContent="center"
          alignItems="center"
          padding={2}
          backgroundColor={theme.diffContextBg}
        >
          <text selectable={false} fg={theme.warning}>
            Binary merge conflict in {entry.path} ({conflictCode}) — press 1 for Current, 2 for
            Incoming, or s to Stage Resolved
          </text>
        </box>
      ) : (
        <box flexGrow={1} minHeight={0} position="relative">
          <scrollbox
            ref={scrollRef}
            flexGrow={1}
            minHeight={0}
            scrollY
            verticalScrollbarOptions={{ visible: false }}
            horizontalScrollbarOptions={{ visible: false }}
            backgroundColor={theme.diffContextBg}
          >
            {conflictFile.parsed.lines.slice(0, MAX_PATCH_LINES).map((line, idx) => (
              <box key={`nm-${idx}`} height={1} paddingLeft={1}>
                <text>
                  <span fg={theme.diffLineNumber}>{String(idx + 1).padStart(4, " ")} </span>
                  <span fg={theme.text}>{line}</span>
                </text>
              </box>
            ))}
          </scrollbox>
          <ScrollIndicator scrollRef={scrollRef} theme={theme} active={focused} />
        </box>
      )}
    </box>
  )
}
