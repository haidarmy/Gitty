import type { ReactNode } from "react"
import type { Theme } from "../../theme"
import { ModalBackdrop } from "../overlays/ModalBackdrop"
import { TextButton } from "./TextButton"

export interface DialogFrameProps {
  title: string
  /** Rows between the title and the actions. */
  bodyRows: number
  maxWidth?: number
  termWidth: number
  termHeight: number
  theme: Theme
  actions: ReactNode
  onClose: () => void
  children: ReactNode
}

/** Text columns inside a dialog of this terminal width. */
export function dialogTextWidth(termWidth: number, maxWidth = 64): number {
  return dialogWidth(termWidth, maxWidth) - 4
}

function dialogWidth(termWidth: number, maxWidth: number): number {
  return Math.min(maxWidth, Math.max(36, termWidth - 6))
}

/** Borderless dialog a quarter down the screen: title, body, right-aligned action buttons. */
export function DialogFrame({
  title, bodyRows, maxWidth = 64, termWidth, termHeight, theme, actions, onClose, children,
}: DialogFrameProps) {
  const width = dialogWidth(termWidth, maxWidth)
  const height = bodyRows + 6 // padding (2), title, actions, and a gap on each side of the body
  return (
    <>
      <ModalBackdrop theme={theme} termWidth={termWidth} termHeight={termHeight} onClose={onClose} />
      <box
        position="absolute"
        left={Math.max(1, Math.floor((termWidth - width) / 2))}
        top={Math.max(1, Math.min(Math.floor(termHeight / 4), termHeight - height - 1))}
        width={width}
        height={height}
        zIndex={20}
        backgroundColor={theme.backgroundPanel}
        paddingTop={1}
        paddingBottom={1}
        paddingLeft={2}
        paddingRight={2}
        flexDirection="column"
        justifyContent="space-between"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <box height={1} flexShrink={0} flexDirection="row" justifyContent="space-between">
          <text selectable={false} fg={theme.text}>
            <b>{title}</b>
          </text>
          <TextButton
            theme={theme}
            onPress={(event) => {
              event.stopPropagation()
              onClose()
            }}
          >
            esc
          </TextButton>
        </box>
        <box height={bodyRows} flexShrink={0} flexDirection="column">{children}</box>
        <box height={1} flexShrink={0} flexDirection="row" justifyContent="flex-end" gap={2}>{actions}</box>
      </box>
    </>
  )
}
