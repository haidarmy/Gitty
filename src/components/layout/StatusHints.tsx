import type { DiffSource } from "../../git/types"
import type { Theme } from "../../theme"
import type { StatusHint } from "../../tree/statusBar"
import { KeyHint } from "../ui/KeyHint"

export interface FooterHint extends StatusHint {
  onPress?: () => void
}

export interface FooterHintOptions {
  sourceMode: DiffSource["mode"]
  focusedPanel: "history" | "stashes" | null
  onOpenCommandPalette: () => void
  onOpenStashPicker: () => void
  sidebarVisible: boolean
  onToggleSidebar: () => void
  onToggleCommitGraph: () => void
  onQuitStashMode: () => void
  onExit: () => void
}

const STASH_HINTS: readonly FooterHint[] = [
  { keyName: "a", label: "apply" },
  { keyName: "p", label: "pop" },
  { keyName: "r", label: "rename" },
  { keyName: "d", label: "drop" },
  { keyName: "/", label: "find" },
]

const HISTORY_HINTS: readonly FooterHint[] = [
  { keyName: "w", label: "compare" },
  { keyName: "d", label: "checkout" },
  { keyName: "p", label: "pick" },
  { keyName: "h", label: "hash" },
  { keyName: "m", label: "msg" },
  { keyName: "/", label: "find" },
]

export function footerHints(options: FooterHintOptions): readonly FooterHint[] {
  if (options.focusedPanel === "stashes") return STASH_HINTS
  if (options.focusedPanel === "history") return HISTORY_HINTS
  const inSubview = options.sourceMode !== "working"
  return [
    { keyName: "?", label: "commands", onPress: options.onOpenCommandPalette },
    ...(options.sidebarVisible ? [] : [{ keyName: "b", label: "files", onPress: options.onToggleSidebar }]),
    { keyName: "z", label: "stashes", onPress: options.onOpenStashPicker },
    { keyName: "ctrl+g", label: "graph", onPress: options.onToggleCommitGraph },
    {
      keyName: "q",
      label: inSubview ? "working tree" : "quit",
      onPress: inSubview ? options.onQuitStashMode : options.onExit,
    },
  ]
}

export interface StatusHintsProps {
  theme: Theme
  hints: readonly FooterHint[]
}

export function StatusHints({ theme, hints }: StatusHintsProps) {
  return (
    <box flexDirection="row" flexShrink={0} gap={2}>
      {hints.map((hint) => (
        <KeyHint key={hint.keyName} theme={theme} keyName={hint.keyName} label={hint.label} onPress={hint.onPress} />
      ))}
    </box>
  )
}
