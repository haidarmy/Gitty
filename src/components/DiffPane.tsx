import {
  pathToFiletype,
  type DiffRenderable,
  type ImageRenderProtocol,
  type ScrollBoxRenderable,
  type SyntaxStyle,
} from "@opentui/core"
import { useEffect, useState, type RefObject } from "react"
import {
  MAX_PATCH_LINES,
  type BinaryImageSide,
  type DiffSource,
  type GitFileEntry,
  type PatchResult,
} from "../git"
import { getFileIcon } from "../icons"
import type { Theme } from "../theme"
import { SECTION_META } from "../tree"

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
  onJumpHunk: (delta: 1 | -1) => void
  onOpenChunkMenu: (x: number, y: number) => void
  onChunkContextMenu: (diffRow: number, x: number, y: number) => void
  onFocusDiff?: () => void
}

function splitDirBase(p: string): { dir: string; base: string } {
  const idx = p.lastIndexOf("/")
  if (idx === -1) return { dir: "", base: p }
  return { dir: p.slice(0, idx + 1), base: p.slice(idx + 1) }
}

const IMAGE_PROTOCOLS: readonly ImageRenderProtocol[] = ["auto", "blocks", "kitty", "sixel"]

function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function formatImageMeta(side: BinaryImageSide, deltaBytes?: number): string {
  const dims = side.info ? `${side.info.width}×${side.info.height} · ${side.info.format.toUpperCase()} · ` : ""
  const size = formatByteSize(side.byteSize)
  if (deltaBytes === undefined || deltaBytes === 0) return `${dims}${size}`
  const sign = deltaBytes > 0 ? "+" : "-"
  return `${dims}${size} (${sign}${formatByteSize(Math.abs(deltaBytes))})`
}

function ImageDiffPanel({
  label,
  side,
  deltaBytes,
  accentColor,
  protocol,
  theme,
  renderError,
  onRenderError,
}: {
  label: string
  side: BinaryImageSide
  deltaBytes?: number
  accentColor: string
  protocol: ImageRenderProtocol
  theme: Theme
  renderError: string | undefined
  onRenderError: (message: string) => void
}) {
  const errText = side.error ?? renderError
  return (
    <box
      flexGrow={1}
      flexBasis={0}
      minWidth={0}
      minHeight={0}
      flexDirection="column"
      border={true}
      borderStyle="rounded"
      borderColor={accentColor}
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
        <text fg={accentColor}>
          <b>{label}</b>
        </text>
        <text fg={theme.textMuted}>{formatImageMeta(side, deltaBytes)}</text>
      </box>
      <box flexGrow={1} minHeight={0} padding={1} justifyContent="center" alignItems="center">
        {errText ? (
          <text fg={theme.error}>{errText}</text>
        ) : side.bytes ? (
          <image
            source={side.bytes}
            fit="fit"
            protocol={protocol}
            width="100%"
            height="100%"
            onError={(err) =>
              onRenderError(err instanceof Error ? err.message : "Failed to decode image")
            }
          />
        ) : null}
      </box>
    </box>
  )

}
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
  onJumpHunk,
  onOpenChunkMenu,
  onChunkContextMenu,
  onFocusDiff,
}: DiffPaneProps) {
  const effectiveView = view === "split" && canSplit ? "split" : "unified"
  const badge =
    source.mode === "ref"
      ? "REF"
      : entry
        ? SECTION_META[entry.section].badge
        : "WORKING"
  const badgeColor =
    source.mode === "ref"
      ? theme.accent
      : entry?.section === "staged"
        ? theme.success
        : entry?.section === "untracked"
          ? theme.info
          : theme.primary

  const parsedPath = entry ? splitDirBase(entry.path) : { dir: "", base: "" }
  const filetype = entry ? pathToFiletype(entry.path) : undefined
  const fileIcon = entry ? getFileIcon(entry.path, nerdIcons) : undefined

  const [imageProtocol, setImageProtocol] = useState<ImageRenderProtocol>("auto")
  const [imageErrors, setImageErrors] = useState<{ before?: string; after?: string }>({})
  const imageDiff = patch?.imageDiff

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
          <text fg={badgeColor}>
            <b>[{badge}]</b>
          </text>
          {entry ? (
            <text>
              {fileIcon?.glyph ? (
                <span fg={fileIcon.color}>{fileIcon.glyph} </span>
              ) : null}
              {entry.oldPath ? (
                <span fg={theme.textMuted}>{entry.oldPath} → </span>
              ) : null}
              {parsedPath.dir ? <span fg={theme.textMuted}>{parsedPath.dir}</span> : null}
              <b fg={focused ? theme.primary : theme.text}>{parsedPath.base}</b>
            </text>
          ) : (
            <text fg={theme.textMuted}>No file selected</text>
          )}
          {entry && !entry.binary ? (
            <text>
              <span fg={theme.diffAdded}>+{entry.additions}</span>{" "}
              <span fg={theme.diffRemoved}>-{entry.deletions}</span>
            </text>
          ) : null}
        </box>

        <box flexDirection="row" gap={1}>
          {hunkCount > 0 ? (
            <box flexDirection="row" gap={1}>
              <box flexDirection="row">
                <text fg={theme.primary} onMouseDown={() => onJumpHunk(-1)}>
                  <b>[↑]</b>
                </text>
                <text fg={theme.info}>
                  {" "}
                  {Math.min(hunkCount, hunkIndex + 1)}/{hunkCount}{" "}
                </text>
                <text fg={theme.primary} onMouseDown={() => onJumpHunk(1)}>
                  <b>[↓]</b>
                </text>
              </box>
              {source.mode === "working" && !patch?.truncated ? (
                <text
                  fg={theme.primary}
                  onMouseDown={(event) => {
                    event.stopPropagation()
                    onOpenChunkMenu(event.x, event.y + 1)
                  }}
                >
                  <b>[chunk ▾]</b>
                </text>
              ) : null}
            </box>
          ) : null}
          {source.mode === "ref" ? (
            <text fg={theme.accent} onMouseDown={onOpenRefPicker}>
              [{source.label}]
            </text>
          ) : null}
          {imageDiff ? (
            <text
              fg={theme.info}
              onMouseDown={(event) => {
                event.stopPropagation()
                cycleImageProtocol()
              }}
            >
              [img:{imageProtocol}]
            </text>
          ) : null}
          <text fg={theme.secondary} onMouseDown={onToggleView}>
            [{effectiveView}
            {view === "split" && !canSplit ? ":auto" : ""}]
          </text>
        </box>
      </box>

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
        <scrollbox
          ref={scrollRef}
          flexGrow={1}
          minHeight={0}
          scrollY
          scrollX={wrapMode === "none"}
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
              <text fg={theme.textMuted}>No changes to display (press c to compare a branch or commit)</text>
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
      )}
    </box>
  )
}
