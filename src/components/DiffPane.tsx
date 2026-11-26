import {
  pathToFiletype,
  type DiffRenderable,
  type ScrollBoxRenderable,
  type SyntaxStyle,
} from "@opentui/core"
import type { RefObject } from "react"
import { MAX_PATCH_LINES, type DiffSource, type GitFileEntry, type PatchResult } from "../git"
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
  theme: Theme
  syntaxStyle: SyntaxStyle
  focused: boolean
  hunkIndex: number
  hunkCount: number
  scrollRef: RefObject<ScrollBoxRenderable | null>
  diffRef: RefObject<DiffRenderable | null>
  onToggleView: () => void
  onOpenRefPicker: () => void
}

function splitDirBase(p: string): { dir: string; base: string } {
  const idx = p.lastIndexOf("/")
  if (idx === -1) return { dir: "", base: p }
  return { dir: p.slice(0, idx + 1), base: p.slice(idx + 1) }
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
  theme,
  syntaxStyle,
  focused,
  hunkIndex,
  hunkCount,
  scrollRef,
  diffRef,
  onToggleView,
  onOpenRefPicker,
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

  return (
    <box
      flexGrow={1}
      height="100%"
      flexDirection="column"
      backgroundColor={theme.background}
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
            <text fg={theme.info}>
              hunk {Math.min(hunkCount, hunkIndex + 1)}/{hunkCount}
            </text>
          ) : null}
          {source.mode === "ref" ? (
            <text fg={theme.accent} onMouseDown={onOpenRefPicker}>
              [{source.label}]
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

      <scrollbox
        ref={scrollRef}
        flexGrow={1}
        minHeight={0}
        scrollY
        scrollX={wrapMode === "none"}
        backgroundColor={theme.diffContextBg}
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
    </box>
  )
}
