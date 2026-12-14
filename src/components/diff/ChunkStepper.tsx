import type { Theme } from "../../theme"
import { TextButton } from "../ui/TextButton"

export interface ChunkStepperProps {
  theme: Theme
  /** Zero-based position. */
  index: number
  count: number
  nerdIcons: boolean
  /** Color of the position, to set conflicts apart from chunks. */
  fg: string
  onStep: (delta: 1 | -1) => void
  /** Arrows only, for narrow panes. */
  compact: boolean
}

/** Columns the stepper takes: two 2-cell arrows around "current/total". */
export function chunkStepperWidth(count: number, compact: boolean): number {
  if (compact) return 3
  return 5 + String(count).length * 2
}

/** Previous, position and next, styled like the file arrows beside them. */
export function ChunkStepper({ theme, index, count, nerdIcons, fg, onStep, compact }: ChunkStepperProps) {
  // Padded to the total's digits, so the arrows stay put while stepping.
  const current = String(Math.min(index, count - 1) + 1).padStart(String(count).length)

  const up = nerdIcons ? "\ueab7" : "↑"
  const down = nerdIcons ? "\ueab4" : "↓"

  return (
    <box flexShrink={0} flexDirection="row">
      <TextButton theme={theme} fg={theme.text} onPress={() => onStep(-1)}>
        {`${up} `}
      </TextButton>
      {compact ? null : <text selectable={false} wrapMode="none" flexShrink={0} fg={fg}>{`${current}/${count}`}</text>}
      <TextButton theme={theme} fg={theme.text} onPress={() => onStep(1)}>
        {compact ? down : ` ${down}`}
      </TextButton>
    </box>
  )
}
