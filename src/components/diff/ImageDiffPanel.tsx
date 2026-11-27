import type { ImageRenderProtocol } from "@opentui/core"
import type { BinaryImageSide } from "../../git/types"
import type { Theme } from "../../theme"
import { formatImageMeta } from "./format"

export interface ImageDiffPanelProps {
  label: string
  side: BinaryImageSide
  deltaBytes?: number
  accentColor: string
  protocol: ImageRenderProtocol
  theme: Theme
  renderError: string | undefined
  onRenderError: (message: string) => void
}

export function ImageDiffPanel({
  label,
  side,
  deltaBytes,
  accentColor,
  protocol,
  theme,
  renderError,
  onRenderError,
}: ImageDiffPanelProps) {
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
