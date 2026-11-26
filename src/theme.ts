import { RGBA, SyntaxStyle, type CliRenderer } from "@opentui/core"

export type ThemeMode = "dark" | "light"

export interface Theme {
  // Surfaces
  background: string
  backgroundPanel: string
  backgroundElement: string
  backgroundActive: string
  // Borders
  border: string
  borderActive: string
  borderSubtle: string
  // Text & semantic
  text: string
  textMuted: string
  primary: string
  secondary: string
  accent: string
  error: string
  warning: string
  success: string
  info: string
  // Diff
  diffAdded: string
  diffRemoved: string
  diffContext: string
  diffHunkHeader: string
  diffHighlightAdded: string
  diffHighlightRemoved: string
  diffAddedBg: string
  diffRemovedBg: string
  diffContextBg: string
  diffLineNumber: string
  diffAddedLineNumberBg: string
  diffRemovedLineNumberBg: string
  // Syntax
  syntaxComment: string
  syntaxKeyword: string
  syntaxFunction: string
  syntaxVariable: string
  syntaxString: string
  syntaxNumber: string
  syntaxType: string
  syntaxOperator: string
  syntaxPunctuation: string
}

export const THEMES: Record<ThemeMode, Theme> = {
  dark: {
    background: "#0a0a0a",
    backgroundPanel: "#141414",
    backgroundElement: "#1e1e1e",
    backgroundActive: "#282828",
    border: "#484848",
    borderActive: "#606060",
    borderSubtle: "#3c3c3c",
    text: "#eeeeee",
    textMuted: "#808080",
    primary: "#fab283",
    secondary: "#5c9cf5",
    accent: "#9d7cd8",
    error: "#e06c75",
    warning: "#f5a742",
    success: "#7fd88f",
    info: "#56b6c2",
    diffAdded: "#4fd6be",
    diffRemoved: "#c53b53",
    diffContext: "#828bb8",
    diffHunkHeader: "#828bb8",
    diffHighlightAdded: "#b8db87",
    diffHighlightRemoved: "#e26a75",
    diffAddedBg: "#20303b",
    diffRemovedBg: "#37222c",
    diffContextBg: "#141414",
    diffLineNumber: "#8f8f8f",
    diffAddedLineNumberBg: "#1b2b34",
    diffRemovedLineNumberBg: "#2d1f26",
    syntaxComment: "#808080",
    syntaxKeyword: "#9d7cd8",
    syntaxFunction: "#fab283",
    syntaxVariable: "#e06c75",
    syntaxString: "#7fd88f",
    syntaxNumber: "#f5a742",
    syntaxType: "#e5c07b",
    syntaxOperator: "#56b6c2",
    syntaxPunctuation: "#eeeeee",
  },
  light: {
    background: "#ffffff",
    backgroundPanel: "#fafafa",
    backgroundElement: "#f5f5f5",
    backgroundActive: "#ebebeb",
    border: "#b8b8b8",
    borderActive: "#a0a0a0",
    borderSubtle: "#d4d4d4",
    text: "#1a1a1a",
    textMuted: "#8a8a8a",
    primary: "#3b7dd8",
    secondary: "#7b5bb6",
    accent: "#d68c27",
    error: "#d1383d",
    warning: "#d68c27",
    success: "#3d9a57",
    info: "#318795",
    diffAdded: "#1e725c",
    diffRemoved: "#c53b53",
    diffContext: "#7086b5",
    diffHunkHeader: "#7086b5",
    diffHighlightAdded: "#4db380",
    diffHighlightRemoved: "#f52a65",
    diffAddedBg: "#d5e5d5",
    diffRemovedBg: "#f7d8db",
    diffContextBg: "#fafafa",
    diffLineNumber: "#595959",
    diffAddedLineNumberBg: "#c5d5c5",
    diffRemovedLineNumberBg: "#e7c8cb",
    syntaxComment: "#8a8a8a",
    syntaxKeyword: "#d68c27",
    syntaxFunction: "#3b7dd8",
    syntaxVariable: "#d1383d",
    syntaxString: "#3d9a57",
    syntaxNumber: "#d68c27",
    syntaxType: "#b0851f",
    syntaxOperator: "#318795",
    syntaxPunctuation: "#1a1a1a",
  },
}

export function createSyntaxStyle(renderer: CliRenderer, theme: Theme): SyntaxStyle {
  return SyntaxStyle.fromStyles(
    {
      default: { fg: RGBA.fromHex(theme.text) },
      comment: { fg: RGBA.fromHex(theme.syntaxComment), italic: true },
      keyword: { fg: RGBA.fromHex(theme.syntaxKeyword), bold: true },
      "keyword.return": { fg: RGBA.fromHex(theme.syntaxKeyword), bold: true },
      "keyword.operator": { fg: RGBA.fromHex(theme.syntaxOperator) },
      function: { fg: RGBA.fromHex(theme.syntaxFunction) },
      "function.call": { fg: RGBA.fromHex(theme.syntaxFunction) },
      method: { fg: RGBA.fromHex(theme.syntaxFunction) },
      variable: { fg: RGBA.fromHex(theme.syntaxVariable) },
      "variable.parameter": { fg: RGBA.fromHex(theme.syntaxVariable) },
      property: { fg: RGBA.fromHex(theme.syntaxVariable) },
      string: { fg: RGBA.fromHex(theme.syntaxString) },
      number: { fg: RGBA.fromHex(theme.syntaxNumber) },
      boolean: { fg: RGBA.fromHex(theme.syntaxNumber) },
      constant: { fg: RGBA.fromHex(theme.syntaxNumber) },
      type: { fg: RGBA.fromHex(theme.syntaxType) },
      constructor: { fg: RGBA.fromHex(theme.syntaxType) },
      operator: { fg: RGBA.fromHex(theme.syntaxOperator) },
      punctuation: { fg: RGBA.fromHex(theme.syntaxPunctuation) },
      "punctuation.bracket": { fg: RGBA.fromHex(theme.syntaxPunctuation) },
      "punctuation.delimiter": { fg: RGBA.fromHex(theme.syntaxPunctuation) },
      tag: { fg: RGBA.fromHex(theme.syntaxKeyword) },
      attribute: { fg: RGBA.fromHex(theme.syntaxFunction) },
    },
    renderer.nativeScene,
  )
}
