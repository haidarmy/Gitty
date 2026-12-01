import type { ImageRenderProtocol } from "@opentui/core"
import type { BinaryImageDiff } from "../../git/types"
import type { Theme } from "../../theme"
import { ImageDiffPanel } from "./ImageDiffPanel"

export interface ImageDiffPairProps {
  imageDiff: BinaryImageDiff
  effectiveView: "split" | "unified"
  imageProtocol: ImageRenderProtocol
  theme: Theme
  imageErrors: { before?: string; after?: string }
  onImageError: (side: "before" | "after", message: string) => void
}

export function ImageDiffPair({
  imageDiff,
  effectiveView,
  imageProtocol,
  theme,
  imageErrors,
  onImageError,
}: ImageDiffPairProps) {
  return (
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
          onRenderError={(msg) => onImageError("before", msg)}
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
          onRenderError={(msg) => onImageError("after", msg)}
        />
      ) : null}
    </box>
  )
}
