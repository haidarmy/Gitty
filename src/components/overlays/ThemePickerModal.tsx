import { type ScrollBoxRenderable } from "@opentui/core"
import { useEffect, useRef } from "react"
import { getTheme, type Theme, type ThemeMode } from "../../theme"

export interface ThemePickerModalProps {
  themes: readonly string[]
  selectedIndex: number
  activeThemeName: string
  themeMode: ThemeMode
  query: string
  termWidth: number
  termHeight: number
  theme: Theme
  onQueryChange: (q: string) => void
  onSelectTheme: (name: string) => void
}

export function ThemePickerModal({
  themes,
  selectedIndex,
  activeThemeName,
  themeMode,
  query,
  termWidth,
  termHeight,
  theme,
  onQueryChange,
  onSelectTheme,
}: ThemePickerModalProps) {
  const scrollRef = useRef<ScrollBoxRenderable | null>(null)
  const selectedName = themes[selectedIndex]

  useEffect(() => {
    if (selectedName && scrollRef.current) {
      scrollRef.current.scrollChildIntoView(`theme-opt:${selectedName}`)
    }
  }, [selectedName, themes.length])

  const modalWidth = Math.min(60, Math.max(38, termWidth - 4))
  const modalHeight = Math.min(22, Math.max(10, termHeight - 4))
  const left = Math.max(1, Math.floor((termWidth - modalWidth) / 2))
  const top = Math.max(1, Math.floor((termHeight - modalHeight) / 2))

  return (
    <box
      position="absolute"
      left={left}
      top={top}
      width={modalWidth}
      height={modalHeight}
      zIndex={20}
      border={true}
      borderStyle="rounded"
      borderColor={theme.primary}
      backgroundColor={theme.backgroundPanel}
      flexDirection="column"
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
        <text fg={theme.primary}>
          <b>Select Theme ({themes.length})</b>
        </text>
        <text fg={theme.textMuted}>[Enter] Apply  [Esc] Revert</text>
      </box>

      <box
        height={1}
        flexShrink={0}
        paddingLeft={1}
        paddingRight={1}
        flexDirection="row"
        backgroundColor={theme.backgroundPanel}
      >
        <text fg={theme.primary}>&gt; </text>
        <input
          value={query}
          placeholder="filter 34 themes (catppuccin, dracula, tokyonight...)"
          focused={true}
          onInput={onQueryChange}
          onSubmit={() => {
            const chosen = themes[selectedIndex]
            if (chosen) onSelectTheme(chosen)
          }}
          backgroundColor={theme.backgroundPanel}
          focusedBackgroundColor={theme.backgroundElement}
          textColor={theme.text}
          cursorColor={theme.primary}
          flexGrow={1}
        />
      </box>

      <scrollbox ref={scrollRef} flexGrow={1} minHeight={0} scrollY>
        {themes.length === 0 ? (
          <box padding={1}>
            <text fg={theme.textMuted}>No matching themes</text>
          </box>
        ) : (
          themes.map((name, idx) => {
            const selected = idx === selectedIndex
            const isSaved = name === activeThemeName
            const swatch = getTheme(name, themeMode)
            return (
              <box
                key={name}
                id={`theme-opt:${name}`}
                height={1}
                flexShrink={0}
                flexDirection="row"
                justifyContent="space-between"
                paddingLeft={1}
                paddingRight={1}
                backgroundColor={selected ? theme.backgroundActive : theme.backgroundPanel}
                onMouseDown={() => onSelectTheme(name)}
              >
                <text>
                  <span fg={selected ? theme.primary : theme.textMuted}>
                    {selected ? "▸ " : "  "}
                  </span>
                  <span fg={selected ? theme.primary : theme.text}>{name}</span>
                  {isSaved ? <span fg={theme.textMuted}> (current)</span> : null}
                </text>
                <text>
                  <span fg={swatch.primary}>●</span>{" "}
                  <span fg={swatch.secondary}>●</span>{" "}
                  <span fg={swatch.diffAdded}>●</span>{" "}
                  <span fg={swatch.diffRemoved}>●</span>
                </text>
              </box>
            )
          })
        )}
      </scrollbox>
    </box>
  )
}
