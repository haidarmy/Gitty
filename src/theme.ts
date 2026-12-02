import { RGBA, SyntaxStyle, type CliRenderer } from "@opentui/core"
import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { deriveWordDiffBg, ensureLineNumberContrast, separateSurfaces } from "./themeColor"
import opencodeJson from "./themes/opencode.json"

export type ThemeMode = "dark" | "light"

type HexColor = `#${string}`
type RefName = string
type Variant = {
  dark: HexColor | RefName
  light: HexColor | RefName
}
type ColorValue = HexColor | RefName | Variant

interface ThemeJson {
  $schema?: string
  defs?: Record<string, HexColor | RefName>
  theme: Record<string, ColorValue>
}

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
  diffAddedWordBg: string
  diffRemovedWordBg: string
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

export const THEME_FILES: Record<string, string> = {
  aura: "aura.json",
  ayu: "ayu.json",
  catppuccin: "catppuccin.json",
  "catppuccin-frappe": "catppuccin-frappe.json",
  "catppuccin-latte": "catppuccin-latte.json",
  "catppuccin-macchiato": "catppuccin-macchiato.json",
  cobalt2: "cobalt2.json",
  cursor: "cursor.json",
  dracula: "dracula.json",
  everforest: "everforest.json",
  flexoki: "flexoki.json",
  github: "github.json",
  "github-light": "github-light.json",
  gruvbox: "gruvbox.json",
  kanagawa: "kanagawa.json",
  "lucent-orng": "lucent-orng.json",
  material: "material.json",
  matrix: "matrix.json",
  mercury: "mercury.json",
  monokai: "monokai.json",
  nightowl: "nightowl.json",
  nord: "nord.json",
  "one-dark": "one-dark.json",
  opencode: "opencode.json",
  "opencode-light": "opencode-light.json",
  orng: "orng.json",
  palenight: "palenight.json",
  rosepine: "rosepine.json",
  solarized: "solarized.json",
  synthwave84: "synthwave84.json",
  tokyonight: "tokyonight.json",
  vercel: "vercel.json",
  vesper: "vesper.json",
  zenburn: "zenburn.json",
}

export const THEME_NAMES = Object.keys(THEME_FILES).sort()
export const DEFAULT_THEME_NAME = "opencode"

const themeCache: Record<string, ThemeJson> = {
  opencode: opencodeJson as ThemeJson,
}

const themesDir = resolve(dirname(fileURLToPath(import.meta.url)), "themes")

function loadThemeJson(name: string): ThemeJson {
  if (themeCache[name]) {
    return themeCache[name]!
  }
  const fileName = THEME_FILES[name]
  if (!fileName) {
    return opencodeJson as ThemeJson
  }
  try {
    const raw = readFileSync(resolve(themesDir, fileName), "utf-8")
    const parsed = JSON.parse(raw) as ThemeJson
    themeCache[name] = parsed
    return parsed
  } catch {
    return opencodeJson as ThemeJson
  }
}

function resolveHex(
  themeJson: ThemeJson,
  value: ColorValue | undefined,
  mode: ThemeMode,
  fallback: string,
  depth = 0,
): string {
  if (!value || depth > 8) return fallback
  const defs = themeJson.defs ?? {}
  if (typeof value === "string") {
    if (value === "transparent" || value === "none") return fallback
    if (value.startsWith("#")) return value
    if (defs[value] !== undefined) {
      return resolveHex(themeJson, defs[value], mode, fallback, depth + 1)
    }
    if (themeJson.theme[value] !== undefined) {
      return resolveHex(themeJson, themeJson.theme[value], mode, fallback, depth + 1)
    }
    return fallback
  }
  return resolveHex(themeJson, value[mode] ?? value.dark ?? value.light, mode, fallback, depth + 1)
}

export function getTheme(name: string, mode: ThemeMode = "dark"): Theme {
  const json = loadThemeJson(name)
  const t = json.theme
  const fb = mode === "dark" ? DEFAULT_DARK : DEFAULT_LIGHT

  const background = resolveHex(json, t.background, mode, fb.background)
  const backgroundPanel = resolveHex(json, t.backgroundPanel, mode, background)
  const backgroundElement = resolveHex(json, t.backgroundElement, mode, backgroundPanel)
  const borderSubtle = resolveHex(json, t.borderSubtle, mode, fb.borderSubtle)
  const backgroundActive = resolveHex(
    json,
    t.backgroundActive ?? t.borderSubtle ?? t.backgroundElement,
    mode,
    borderSubtle,
  )
  const text = resolveHex(json, t.text, mode, fb.text)
  const textMuted = resolveHex(json, t.textMuted, mode, fb.textMuted)
  const diffContextBg = resolveHex(
    json,
    t.diffContextBg ?? t.backgroundPanel,
    mode,
    backgroundPanel,
  )
  const rawLineNumber = resolveHex(json, t.diffLineNumber ?? t.textMuted, mode, fb.diffLineNumber)
  const diffAdded = resolveHex(json, t.diffAdded ?? t.success, mode, fb.diffAdded)
  const diffRemoved = resolveHex(json, t.diffRemoved ?? t.error, mode, fb.diffRemoved)
  const diffAddedBg = resolveHex(json, t.diffAddedBg, mode, fb.diffAddedBg)
  const diffRemovedBg = resolveHex(json, t.diffRemovedBg, mode, fb.diffRemovedBg)

  return {
    ...separateSurfaces({ background, backgroundPanel, backgroundElement, backgroundActive }, text),
    border: resolveHex(json, t.border, mode, fb.border),
    borderActive: resolveHex(json, t.borderActive, mode, fb.borderActive),
    borderSubtle,
    text,
    textMuted,
    primary: resolveHex(json, t.primary ?? t.syntaxFunction, mode, fb.primary),
    secondary: resolveHex(json, t.secondary ?? t.syntaxKeyword, mode, fb.secondary),
    accent: resolveHex(json, t.accent ?? t.syntaxType, mode, fb.accent),
    error: resolveHex(json, t.error, mode, fb.error),
    warning: resolveHex(json, t.warning, mode, fb.warning),
    success: resolveHex(json, t.success, mode, fb.success),
    info: resolveHex(json, t.info, mode, fb.info),
    diffAdded,
    diffRemoved,
    diffContext: resolveHex(json, t.diffContext ?? t.textMuted, mode, fb.diffContext),
    diffHunkHeader: resolveHex(json, t.diffHunkHeader ?? t.textMuted, mode, fb.diffHunkHeader),
    diffHighlightAdded: resolveHex(
      json,
      t.diffHighlightAdded ?? t.diffAdded ?? t.success,
      mode,
      fb.diffHighlightAdded,
    ),
    diffHighlightRemoved: resolveHex(
      json,
      t.diffHighlightRemoved ?? t.diffRemoved ?? t.error,
      mode,
      fb.diffHighlightRemoved,
    ),
    diffAddedBg,
    diffRemovedBg,
    diffAddedWordBg: resolveHex(
      json,
      t.diffAddedWordBg,
      mode,
      deriveWordDiffBg(diffAddedBg, diffAdded, text, diffContextBg),
    ),
    diffRemovedWordBg: resolveHex(
      json,
      t.diffRemovedWordBg,
      mode,
      deriveWordDiffBg(diffRemovedBg, diffRemoved, text, diffContextBg),
    ),
    diffContextBg,
    diffLineNumber: ensureLineNumberContrast(rawLineNumber, textMuted, diffContextBg),
    diffAddedLineNumberBg: resolveHex(
      json,
      t.diffAddedLineNumberBg ?? t.diffAddedBg,
      mode,
      fb.diffAddedLineNumberBg,
    ),
    diffRemovedLineNumberBg: resolveHex(
      json,
      t.diffRemovedLineNumberBg ?? t.diffRemovedBg,
      mode,
      fb.diffRemovedLineNumberBg,
    ),
    syntaxComment: resolveHex(json, t.syntaxComment ?? t.textMuted, mode, fb.syntaxComment),
    syntaxKeyword: resolveHex(json, t.syntaxKeyword, mode, fb.syntaxKeyword),
    syntaxFunction: resolveHex(json, t.syntaxFunction, mode, fb.syntaxFunction),
    syntaxVariable: resolveHex(json, t.syntaxVariable ?? t.text, mode, fb.syntaxVariable),
    syntaxString: resolveHex(json, t.syntaxString, mode, fb.syntaxString),
    syntaxNumber: resolveHex(json, t.syntaxNumber, mode, fb.syntaxNumber),
    syntaxType: resolveHex(json, t.syntaxType, mode, fb.syntaxType),
    syntaxOperator: resolveHex(json, t.syntaxOperator, mode, fb.syntaxOperator),
    syntaxPunctuation: resolveHex(json, t.syntaxPunctuation ?? t.text, mode, fb.syntaxPunctuation),
  }
}

const DEFAULT_DARK: Theme = {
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
  diffAddedWordBg: "#347672",
  diffRemovedWordBg: "#732d3c",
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
}

const DEFAULT_LIGHT: Theme = {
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
  diffAddedWordBg: "#88b5a2",
  diffRemovedWordBg: "#e296a2",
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
}

export const THEMES: Record<ThemeMode, Theme> = {
  dark: DEFAULT_DARK,
  light: DEFAULT_LIGHT,
}

export function createSyntaxStyle(renderer: CliRenderer, theme: Theme): SyntaxStyle {
  return SyntaxStyle.fromStyles(
    {
      default: { fg: RGBA.fromHex(theme.text) },
      comment: { fg: RGBA.fromHex(theme.syntaxComment), italic: true },
      "comment.documentation": { fg: RGBA.fromHex(theme.syntaxComment), italic: true },
      keyword: { fg: RGBA.fromHex(theme.syntaxKeyword), bold: true },
      "keyword.import": { fg: RGBA.fromHex(theme.syntaxKeyword) },
      "keyword.return": { fg: RGBA.fromHex(theme.syntaxKeyword), bold: true },
      "keyword.conditional": { fg: RGBA.fromHex(theme.syntaxKeyword), italic: true },
      "keyword.repeat": { fg: RGBA.fromHex(theme.syntaxKeyword), italic: true },
      "keyword.type": { fg: RGBA.fromHex(theme.syntaxType), bold: true, italic: true },
      "keyword.function": { fg: RGBA.fromHex(theme.syntaxFunction) },
      "keyword.operator": { fg: RGBA.fromHex(theme.syntaxOperator) },
      "keyword.modifier": { fg: RGBA.fromHex(theme.syntaxKeyword), italic: true },
      "keyword.exception": { fg: RGBA.fromHex(theme.syntaxKeyword), italic: true },
      function: { fg: RGBA.fromHex(theme.syntaxFunction) },
      "function.call": { fg: RGBA.fromHex(theme.syntaxFunction) },
      "function.method": { fg: RGBA.fromHex(theme.syntaxFunction) },
      "function.method.call": { fg: RGBA.fromHex(theme.syntaxVariable) },
      method: { fg: RGBA.fromHex(theme.syntaxFunction) },
      variable: { fg: RGBA.fromHex(theme.syntaxVariable) },
      "variable.parameter": { fg: RGBA.fromHex(theme.syntaxVariable) },
      "variable.member": { fg: RGBA.fromHex(theme.syntaxFunction) },
      property: { fg: RGBA.fromHex(theme.syntaxVariable) },
      parameter: { fg: RGBA.fromHex(theme.syntaxVariable) },
      string: { fg: RGBA.fromHex(theme.syntaxString) },
      symbol: { fg: RGBA.fromHex(theme.syntaxString) },
      number: { fg: RGBA.fromHex(theme.syntaxNumber) },
      boolean: { fg: RGBA.fromHex(theme.syntaxNumber) },
      constant: { fg: RGBA.fromHex(theme.syntaxNumber) },
      type: { fg: RGBA.fromHex(theme.syntaxType) },
      module: { fg: RGBA.fromHex(theme.syntaxType) },
      class: { fg: RGBA.fromHex(theme.syntaxType) },
      constructor: { fg: RGBA.fromHex(theme.syntaxType) },
      operator: { fg: RGBA.fromHex(theme.syntaxOperator) },
      bracket: { fg: RGBA.fromHex(theme.syntaxPunctuation) },
      punctuation: { fg: RGBA.fromHex(theme.syntaxPunctuation) },
      "punctuation.bracket": { fg: RGBA.fromHex(theme.syntaxPunctuation) },
      "punctuation.delimiter": { fg: RGBA.fromHex(theme.syntaxPunctuation) },
      "punctuation.special": { fg: RGBA.fromHex(theme.syntaxOperator) },
      tag: { fg: RGBA.fromHex(theme.syntaxKeyword) },
      attribute: { fg: RGBA.fromHex(theme.syntaxFunction) },
    },
    renderer.nativeScene,
  )
}
