import {
  pathToFiletype,
  type DiffRenderable,
  type ImageRenderProtocol,
  type ScrollBoxRenderable,
  type SyntaxStyle,
} from "@opentui/core"
import { useEffect, useState, type RefObject } from "react"
import { MAX_PATCH_LINES } from "../../git/patch"
import type { DiffSource, GitFileEntry, PatchResult } from "../../git/types"
import type { ConflictResolutionApi } from "../../hooks/useConflictResolution"
import type { Theme } from "../../theme"
import { SECTION_META } from "../../tree/rows"
import { ConflictPane } from "../conflict/ConflictPane"
import { ScrollIndicator } from "../ui/ScrollIndicator"
import { FileHeader } from "./FileHeader"
import { ImageDiffPanel } from "./ImageDiffPanel"

export interface DiffPaneProps {
  entry: GitFileEntry | undefined
  patch: PatchResult | undefined
  loading: boolean
  error: string | undefined
  view: "split" | "unified"
  canSplit: boolean
  wrapMode: "none" | "char"
  source: DiffSource
  nerdIcons: boolean
  theme: Theme
  syntaxStyle: SyntaxStyle
  focused: boolean
  hunkIndex: number
  hunkCount: number
  scrollRef: RefObject<ScrollBoxRenderable | null>
  diffRef: RefObject<DiffRenderable | null>
  onToggleView: () => void
  onOpenRefPicker: () => void
  onOpenStashPicker?: () => void
  onJumpHunk: (delta: 1 | -1) => void
  onOpenChunkMenu: (x: number, y: number) => void
  onChunkContextMenu: (diffRow: number, x: number, y: number) => void
  onFocusDiff?: () => void
  conflict?: ConflictResolutionApi
}

export interface DiffHeaderInfo {
  entry: GitFileEntry | undefined
  patch: PatchResult | undefined
  source: DiffSource
  badge: string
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
  onOpenChunkMenu: (x: number, y: number) => void
  conflict?: ConflictResolutionApi
}

const IMAGE_PROTOCOLS: readonly ImageRenderProtocol[] = ["auto", "blocks", "kitty", "sixel"]

export function DiffPane({
  entry,
  patch,
  loading,
  error,
  view,
  canSplit,
  wrapMode,
  source,
  nerdIcons,
  theme,
  syntaxStyle,
  focused,
  hunkIndex,
  hunkCount,
  scrollRef,
  diffRef,
  onToggleView,
  onOpenRefPicker,
  onOpenStashPicker,
  onJumpHunk,
  onOpenChunkMenu,
  onChunkContextMenu,
  onFocusDiff,
  conflict,
}: DiffPaneProps) {
  const effectiveView = view === "split" && canSplit ? "split" : "unified"
  const badge =
    source.mode === "ref"
      ? "REF"
      : source.mode === "stash"
        ? "STASH"
        : entry
          ? SECTION_META[entry.section].badge
          : "WORKING"

  const filetype = entry ? pathToFiletype(entry.path) : undefined

  const [imageProtocol, setImageProtocol] = useState<ImageRenderProtocol>("auto")
  const [imageErrors, setImageErrors] = useState<{ before?: string; after?: string }>({})
  const isConflict = source.mode === "working" && entry?.section === "conflicts"
  const imageDiff = isConflict ? conflict?.conflictFile?.stages.imageDiff : patch?.imageDiff
  useEffect(() => {
    setImageErrors({})
  }, [imageDiff])

  const cycleImageProtocol = () => {
    setImageProtocol((prev) => {
      const idx = IMAGE_PROTOCOLS.indexOf(prev)
      return IMAGE_PROTOCOLS[(idx + 1) % IMAGE_PROTOCOLS.length]!
    })
  }

  return (
    <box
      flexGrow={1}
      height="100%"
      flexDirection="column"
      backgroundColor={theme.background}
      onMouseDown={() => onFocusDiff?.()}
    >
      <FileHeader
        theme={theme}
        info={{
          entry,
          patch,
          source,
          badge,
          view,
          canSplit,
          effectiveView,
          focused,
          nerdIcons,
          hunkIndex,
          hunkCount,
          hasImageDiff: Boolean(imageDiff),
          imageProtocol,
          cycleImageProtocol,
          onToggleView,
          onOpenRefPicker,
          onOpenStashPicker,
          onJumpHunk,
          onOpenChunkMenu,
          conflict,
        }}
      />

      {isConflict && entry && conflict ? (
        <ConflictPane
          entry={entry}
          conflict={conflict}
          wrapMode={wrapMode}
          effectiveDiffView={effectiveView}
          imageProtocol={imageProtocol}
          theme={theme}
          focused={focused}
          scrollRef={scrollRef}
        />
      ) : (
        <>
      {patch?.truncated ? (
        <box
          height={1}
          flexShrink={0}
          paddingLeft={1}
          paddingRight={1}
          backgroundColor={theme.backgroundActive}
        >
          <text fg={theme.warning}>
            Diff truncated to {MAX_PATCH_LINES} of {patch.totalLines} lines for responsiveness
          </text>
        </box>
      ) : null}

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
              label={imageDiff.after ? "- BEFORE" : "- DELETED"}
              side={imageDiff.before}
              accentColor={theme.diffRemoved}
              protocol={imageProtocol}
              theme={theme}
              renderError={imageErrors.before}
              onRenderError={(msg) => setImageErrors((prev) => ({ ...prev, before: msg }))}
            />
          ) : null}
          {imageDiff.after ? (
            <ImageDiffPanel
              label={imageDiff.before ? "+ AFTER" : "+ ADDED"}
              side={imageDiff.after}
              deltaBytes={
                imageDiff.before ? imageDiff.after.byteSize - imageDiff.before.byteSize : undefined
              }
              accentColor={theme.diffAdded}
              protocol={imageProtocol}
              theme={theme}
              renderError={imageErrors.after}
              onRenderError={(msg) => setImageErrors((prev) => ({ ...prev, after: msg }))}
            />
          ) : null}
        </box>
      ) : (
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
          onMouseDown={(event) => {
            if (
              event.button === 2 &&
              source.mode === "working" &&
              entry &&
              !entry.binary &&
              patch &&
              !patch.empty &&
              !patch.truncated &&
              hunkCount > 0
            ) {
              event.stopPropagation()
              const boxTop = scrollRef.current?.y ?? 1
              const scrollTop = scrollRef.current?.scrollTop ?? 0
              const diffRow = Math.max(0, event.y - boxTop + scrollTop)
              onChunkContextMenu(diffRow, event.x, event.y)
            }
          }}
        >
          {!entry ? (
            <box flexGrow={1} justifyContent="center" alignItems="center" padding={2}>
              <text fg={theme.textMuted}>
                No changes to display (press c to compare a branch or commit)
              </text>
            </box>
          ) : loading && !patch ? (
            <box flexGrow={1} justifyContent="center" alignItems="center" padding={2}>
              <text fg={theme.textMuted}>Loading diff for {entry.path}…</text>
            </box>
          ) : error ? (
            <box flexGrow={1} justifyContent="center" alignItems="center" padding={2}>
              <text fg={theme.error}>Failed to load diff: {error}</text>
            </box>
          ) : entry.binary || patch?.binary ? (
            <box flexGrow={1} justifyContent="center" alignItems="center" padding={2}>
              <text fg={theme.warning}>Binary file changed ({entry.path})</text>
            </box>
          ) : !patch || patch.empty ? (
            <box flexGrow={1} justifyContent="center" alignItems="center" padding={2}>
              <text fg={theme.textMuted}>No textual diff for {entry.path}</text>
            </box>
          ) : (
            <diff
              ref={diffRef}
              diff={patch.patch}
              view={effectiveView}
              syncScroll={true}
              filetype={filetype}
              syntaxStyle={syntaxStyle}
              showLineNumbers={true}
              wrapMode={wrapMode}
              width="100%"
              fg={theme.text}
              addedBg={theme.diffAddedBg}
              removedBg={theme.diffRemovedBg}
              contextBg={theme.diffContextBg}
              addedSignColor={theme.diffHighlightAdded}
              removedSignColor={theme.diffHighlightRemoved}
              lineNumberFg={theme.diffLineNumber}
              lineNumberBg={theme.diffContextBg}
              addedLineNumberBg={theme.diffAddedLineNumberBg}
              removedLineNumberBg={theme.diffRemovedLineNumberBg}
              gutter={{ paddingLeft: 1, paddingRight: 1 }}
            />
          )}
          </scrollbox>
          <ScrollIndicator scrollRef={scrollRef} theme={theme} active={focused} />
        </box>
      )}
        </>
      )}
    </box>
  )
}
