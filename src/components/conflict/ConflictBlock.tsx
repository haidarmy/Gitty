import type { Theme } from "../../theme"
import { ACCENT_BAR } from "../ui/accentBar"
import { KeyHint } from "../ui/KeyHint"
import type { ConflictChoice, ConflictRegion } from "../../tree/conflicts"

export interface ConflictBlockProps {
  region: ConflictRegion
  total: number
  isActive: boolean
  theme: Theme
  onSelect: () => void
  onResolve: (choice: ConflictChoice) => void
}

export function formatConflictLineNo(lineNo: number): string {
  return String(lineNo).padStart(4, " ")
}

function renderSideLines(
  keyPrefix: string,
  lines: readonly string[],
  startLineNo: number | null,
  bgColor: string,
  railColor: string,
  textColor: string,
  theme: Theme,
) {
  if (lines.length === 0) {
    return (
      <box height={1} paddingLeft={1} backgroundColor={bgColor}>
        <text selectable={false} fg={theme.textMuted}>
          {"     │ (empty)"}
        </text>
      </box>
    )
  }
  return lines.map((line, idx) => (
    <box key={`${keyPrefix}-${idx}`} height={1} paddingLeft={1} backgroundColor={bgColor}>
      <text>
        <span fg={theme.diffLineNumber}>
          {startLineNo !== null ? `${formatConflictLineNo(startLineNo + idx)} ` : "     "}
        </span>
        <span fg={railColor}>│ </span>
        <span fg={textColor}>{line}</span>
      </text>
    </box>
  ))
}

export function ConflictBlock({
  region,
  total,
  isActive,
  theme,
  onSelect,
  onResolve,
}: ConflictBlockProps) {
  const hasBase = region.baseLines !== undefined
  return (
    <box flexDirection="column" onMouseDown={onSelect}>
      <box height={1} flexDirection="row" backgroundColor={theme.backgroundPanel}>
        <text selectable={false} fg={isActive ? theme.primary : theme.borderSubtle}>
          {isActive ? ACCENT_BAR : " "}
        </text>
        <text selectable={false} fg={isActive ? theme.warning : theme.textMuted}>
          <b>
            {" "}
            Conflict {region.index + 1}/{total}
          </b>
        </text>
      </box>

      <box
        height={1}
        flexDirection="row"
        gap={2}
        paddingLeft={2}
        backgroundColor={theme.backgroundElement}
      >
        <KeyHint theme={theme} keyName="1" label="accept current" fg={theme.diffAdded} onPress={() => onResolve("current")} />
        <KeyHint theme={theme} keyName="2" label="accept incoming" fg={theme.secondary} onPress={() => onResolve("incoming")} />
        <KeyHint theme={theme} keyName="3" label="accept both" fg={theme.accent} onPress={() => onResolve("both")} />
        <KeyHint theme={theme} keyName="4" label={hasBase ? "accept base" : "swap both"} fg={hasBase ? theme.info : theme.textMuted} onPress={() => onResolve(hasBase ? "base" : "both-reverse")} />
      </box>

      <box height={1} paddingLeft={1} backgroundColor={theme.diffAddedBg}>
        <text selectable={false} fg={theme.diffAdded}>
          <b>Current · {region.currentLabel}</b>
        </text>
      </box>

      {renderSideLines(
        `cur-${region.index}`,
        region.currentLines,
        region.startLine + 2,
        theme.diffAddedBg,
        theme.diffAdded,
        theme.text,
        theme,
      )}

      {region.baseLines !== undefined ? (
        <>
          <box height={1} paddingLeft={1} backgroundColor={theme.backgroundElement}>
            <text selectable={false} fg={theme.info}>
              <b>Base · {region.baseLabel ?? "Base"}</b>
            </text>
          </box>
          {renderSideLines(
            `base-${region.index}`,
            region.baseLines,
            null,
            theme.backgroundElement,
            theme.info,
            theme.textMuted,
            theme,
          )}
        </>
      ) : null}

      <box height={1} paddingLeft={1} backgroundColor={theme.backgroundPanel}>
        <text selectable={false} fg={theme.border}>
          {""}
        </text>
      </box>

      {renderSideLines(
        `inc-${region.index}`,
        region.incomingLines,
        region.endLine - region.incomingLines.length + 1,
        theme.backgroundActive,
        theme.secondary,
        theme.text,
        theme,
      )}

      <box height={1} paddingLeft={1} backgroundColor={theme.backgroundActive}>
        <text selectable={false} fg={theme.secondary}>
          <b>Incoming · {region.incomingLabel}</b>
        </text>
      </box>
    </box>
  )
}
