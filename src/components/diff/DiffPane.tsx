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
import type { DiffChunk } from "../../tree/types"
import { ConflictPane } from "../conflict/ConflictPane"
import { ScrollIndicator } from "../ui/ScrollIndicator"
import { ChunkMarker } from "./ChunkMarker"
import { DiffMessage, diffMessage } from "./DiffMessage"
import { FileHeader } from "./FileHeader"
import { ImageDiffPair } from "./ImageDiffPair"
import {
  getInlineTreeSitterClient,
  PLAINTEXT_FILETYPE,
  useInlineWordHighlights,
} from "./inlineWords"

export interface DiffPaneProps {
  entry: GitFileEntry | undefined
  patch: PatchResult | undefined
  loading: boolean
  error: string | undefined
  width: number
  compact: boolean
  hasPrevFile: boolean
  hasNextFile: boolean
  onSelectFile: (delta: 1 | -1) => void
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
  /** The chunk the stepper is on; marked in the margin when there are several. */
  activeChunk?: DiffChunk
  scrollRef: RefObject<ScrollBoxRenderable | null>
  diffRef: RefObject<DiffRenderable | null>
  onToggleView: () => void
  onOpenRefPicker: () => void
  onOpenStashPicker?: () => void
  onJumpHunk: (delta: 1 | -1) => void
  onChunkContextMenu: (diffRow: number, x: number, y: number) => void
  onFocusDiff?: () => void
  conflict?: ConflictResolutionApi
}

const IMAGE_PROTOCOLS: readonly ImageRenderProtocol[] = ["auto", "blocks", "kitty", "sixel"]

export function DiffPane({
  entry,
  patch,
  loading,
  error,
  view,
  width,
  compact,
  hasPrevFile,
  hasNextFile,
  onSelectFile,
  canSplit,
  wrapMode,
  source,
  nerdIcons,
  theme,
  syntaxStyle,
  focused,
  hunkIndex,
  hunkCount,
  activeChunk,
  scrollRef,
  diffRef,
  onToggleView,
  onOpenRefPicker,
  onOpenStashPicker,
  onJumpHunk,
  onChunkContextMenu,
  onFocusDiff,
  conflict,
}: DiffPaneProps) {
  const effectiveView = view === "split" && canSplit ? "split" : "unified"
  const filetype = entry ? pathToFiletype(entry.path) : undefined
  const inlineTreeSitterClient = getInlineTreeSitterClient()

  const [imageProtocol, setImageProtocol] = useState<ImageRenderProtocol>("auto")
  const [imageErrors, setImageErrors] = useState<{ before?: string; after?: string }>({})
  const isConflict = source.mode === "working" && entry?.section === "conflicts"
  const imageDiff = isConflict ? conflict?.conflictFile?.stages.imageDiff : patch?.imageDiff
  const showingDiff =
    !isConflict &&
    !(imageDiff && (imageDiff.before || imageDiff.after)) &&
    Boolean(entry && patch && !patch.empty && !entry.binary && !patch.binary)
  useInlineWordHighlights({
    diffRef,
    patchText: patch?.patch,
    showingDiff,
    view: effectiveView,
    wrapMode,
    filetype,
    addedWordBg: theme.diffAddedWordBg,
    removedWordBg: theme.diffRemovedWordBg,
  })

  useEffect(() => {
    setImageErrors({})
  }, [imageDiff])

  const cycleImageProtocol = () => {
    setImageProtocol((prev) => {
      const idx = IMAGE_PROTOCOLS.indexOf(prev)
      return IMAGE_PROTOCOLS[(idx + 1) % IMAGE_PROTOCOLS.length]!
    })
  }

  const message = diffMessage({ entry, patch, loading, error, theme })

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
          view,
          width,
          compact,
          hasPrevFile,
          hasNextFile,
          onSelectFile,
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
          paddingLeft={2}
          paddingRight={2}
          backgroundColor={theme.backgroundElement}
        >
          <text fg={theme.warning}>
            Diff truncated to {MAX_PATCH_LINES} of {patch.totalLines} lines for responsiveness
          </text>
        </box>
      ) : null}

      {imageDiff && (imageDiff.before || imageDiff.after) ? (
        <ImageDiffPair
          imageDiff={imageDiff}
          effectiveView={effectiveView}
          imageProtocol={imageProtocol}
          theme={theme}
          imageErrors={imageErrors}
          onImageError={(side, msg) => setImageErrors((prev) => ({ ...prev, [side]: msg }))}
        />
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
          backgroundColor={theme.background}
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
          {message || !entry || !patch ? (
            <DiffMessage text={message?.text ?? ""} color={message?.color ?? theme.textMuted} />
          ) : (
            <diff
              ref={diffRef}
              diff={patch.patch}
              view={effectiveView}
              syncScroll={true}
              filetype={filetype ?? PLAINTEXT_FILETYPE}
              treeSitterClient={inlineTreeSitterClient}
              syntaxStyle={syntaxStyle}
              showLineNumbers={true}
              wrapMode={wrapMode}
              width="100%"
              fg={theme.text}
              addedBg={theme.diffAddedBg}
              removedBg={theme.diffRemovedBg}
              contextBg={theme.background}
              addedSignColor={theme.diffHighlightAdded}
              removedSignColor={theme.diffHighlightRemoved}
              lineNumberFg={theme.diffLineNumber}
              lineNumberBg={theme.background}
              addedLineNumberBg={theme.diffAddedLineNumberBg}
              removedLineNumberBg={theme.diffRemovedLineNumberBg}
              gutter={{ paddingLeft: 1, paddingRight: 1 }}
            />
          )}
          </scrollbox>
          {activeChunk && hunkCount > 1 && wrapMode === "none" && !message && patch ? (
            <ChunkMarker scrollRef={scrollRef} chunk={activeChunk} theme={theme} />
          ) : null}
          <ScrollIndicator scrollRef={scrollRef} theme={theme} active={focused} />
        </box>
      )}
        </>
      )}
    </box>
  )
}
