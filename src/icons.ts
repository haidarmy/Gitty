import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, join } from "node:path"
import type { ThemeMode } from "./theme"
import type { CommitGraphLayout } from "./tree/commitGraph"

export interface FileIcon {
  glyph: string
  color: string
}

const DEFAULT_FILE_ICON: FileIcon = { glyph: "\uf15b", color: "#8a99ad" } // 
const FOLDER_OPEN_ICON: FileIcon = { glyph: "\uf07c", color: "#e8a838" } // 
const FOLDER_CLOSED_ICON: FileIcon = { glyph: "\uf07b", color: "#dcb67a" } // 

const SPECIAL_FOLDER_COLORS: Record<string, string> = {
  src: "#42a5f5",
  components: "#ab47bc",
  test: "#66bb6a",
  tests: "#66bb6a",
  __tests__: "#66bb6a",
  docs: "#29b6f6",
  ".github": "#7e57c2",
  ".git": "#f14c28",
  node_modules: "#8bc34a",
  public: "#26a69a",
  assets: "#ffa726",
  scripts: "#ec407a",
  config: "#78909c",
}

const EXACT_NAME_ICONS: Record<string, FileIcon> = {
  "package.json": { glyph: "\ue71e", color: "#e8274b" }, // 
  "package-lock.json": { glyph: "\ue71e", color: "#7a0d21" },
  "bun.lock": { glyph: "\ue76f", color: "#fbf0df" }, // 
  "bun.lockb": { glyph: "\ue76f", color: "#fbf0df" },
  "bunfig.toml": { glyph: "\ue76f", color: "#fbf0df" },
  "tsconfig.json": { glyph: "\ue628", color: "#3178c6" }, // 
  "jsconfig.json": { glyph: "\ue74e", color: "#f1e05a" }, // 
  ".gitignore": { glyph: "\ue702", color: "#f14c28" }, // 
  ".gitattributes": { glyph: "\ue702", color: "#f14c28" },
  ".gitmodules": { glyph: "\ue702", color: "#f14c28" },
  dockerfile: { glyph: "\uf308", color: "#2496ed" }, // 
  "docker-compose.yml": { glyph: "\uf308", color: "#2496ed" },
  "docker-compose.yaml": { glyph: "\uf308", color: "#2496ed" },
  makefile: { glyph: "\ue779", color: "#6d8086" }, // 
  "cargo.toml": { glyph: "\ue7a8", color: "#dea584" }, // 
  "cargo.lock": { glyph: "\ue7a8", color: "#dea584" },
  "go.mod": { glyph: "\ue627", color: "#00add8" }, // 
  "go.sum": { glyph: "\ue627", color: "#00add8" },
  "readme.md": { glyph: "\uf48a", color: "#42a5f5" }, // 
  license: { glyph: "\uf0219", color: "#d0bf41" }, // 󰈙
  "license.md": { glyph: "\uf0219", color: "#d0bf41" },
  ".env": { glyph: "\uf462", color: "#ecd53f" }, // 
  ".env.local": { glyph: "\uf462", color: "#ecd53f" },
  ".env.example": { glyph: "\uf462", color: "#ecd53f" },
}

const EXTENSION_ICONS: Record<string, FileIcon> = {
  ts: { glyph: "\ue628", color: "#3178c6" }, // 
  cts: { glyph: "\ue628", color: "#3178c6" },
  mts: { glyph: "\ue628", color: "#3178c6" },
  tsx: { glyph: "\ue7ba", color: "#20c2e3" }, // 
  js: { glyph: "\ue74e", color: "#f1e05a" }, // 
  cjs: { glyph: "\ue74e", color: "#f1e05a" },
  mjs: { glyph: "\ue74e", color: "#f1e05a" },
  jsx: { glyph: "\ue7ba", color: "#61dafb" }, // 
  json: { glyph: "\ue60b", color: "#cbcb41" }, // 
  jsonc: { glyph: "\ue60b", color: "#cbcb41" },
  json5: { glyph: "\ue60b", color: "#cbcb41" },
  md: { glyph: "\ue609", color: "#519aba" }, // 
  mdx: { glyph: "\ue609", color: "#f9ac00" },
  css: { glyph: "\ue749", color: "#42a5f5" }, // 
  scss: { glyph: "\ue603", color: "#f55385" }, // 
  less: { glyph: "\ue758", color: "#563d7c" }, // 
  html: { glyph: "\ue736", color: "#e34c26" }, // 
  vue: { glyph: "\ufd42", color: "#41b883" }, // ﵂
  svelte: { glyph: "\ue697", color: "#ff3e00" }, // 
  py: { glyph: "\ue73c", color: "#3572a5" }, // 
  rs: { glyph: "\ue7a8", color: "#dea584" }, // 
  go: { glyph: "\ue627", color: "#00add8" }, // 
  zig: { glyph: "\ue6a9", color: "#f7a41d" }, // 
  c: { glyph: "\ue61e", color: "#599eff" }, // 
  h: { glyph: "\ue61e", color: "#a074c4" },
  cpp: { glyph: "\ue61d", color: "#f34b7d" }, // 
  hpp: { glyph: "\ue61d", color: "#a074c4" },
  java: { glyph: "\ue738", color: "#b07219" }, // 
  kt: { glyph: "\ue634", color: "#a97bff" }, // 
  swift: { glyph: "\ue755", color: "#f05138" }, // 
  rb: { glyph: "\ue739", color: "#cc342d" }, // 
  php: { glyph: "\ue73d", color: "#777bb4" }, // 
  sh: { glyph: "\uf489", color: "#89e051" }, // 
  bash: { glyph: "\uf489", color: "#89e051" },
  zsh: { glyph: "\uf489", color: "#89e051" },
  fish: { glyph: "\uf489", color: "#89e051" },
  yml: { glyph: "\uf481", color: "#cb171e" }, // 
  yaml: { glyph: "\uf481", color: "#cb171e" },
  toml: { glyph: "\ue6b2", color: "#9c4221" }, // 
  xml: { glyph: "\uf05c0", color: "#e37933" }, // 󰗀
  svg: { glyph: "\uf1c5", color: "#ffb13b" }, // 
  png: { glyph: "\uf1c5", color: "#a074c4" },
  jpg: { glyph: "\uf1c5", color: "#a074c4" },
  jpeg: { glyph: "\uf1c5", color: "#a074c4" },
  gif: { glyph: "\uf1c5", color: "#a074c4" },
  webp: { glyph: "\uf1c5", color: "#a074c4" },
  ico: { glyph: "\uf1c5", color: "#cbcb41" },
  sql: { glyph: "\uf1c0", color: "#e38c00" }, // 
  prisma: { glyph: "\ue684", color: "#5a67d8" }, // 
  graphql: { glyph: "\ue662", color: "#e10098" }, // 
  gql: { glyph: "\ue662", color: "#e10098" },
  lock: { glyph: "\uf023", color: "#8a99ad" }, // 
  txt: { glyph: "\uf15c", color: "#89e051" }, // 
  log: { glyph: "\uf15c", color: "#8a99ad" },
}

export function getFileIcon(filePath: string, nerdIcons = true): FileIcon {
  const slashIdx = filePath.lastIndexOf("/")
  const base = (slashIdx === -1 ? filePath : filePath.slice(slashIdx + 1)).toLowerCase()

  let resolved: FileIcon | undefined = EXACT_NAME_ICONS[base]

  if (!resolved) {
    if (base.endsWith(".test.ts") || base.endsWith(".spec.ts")) {
      resolved = { glyph: "\uf0668", color: "#3178c6" }
    } else if (base.endsWith(".test.tsx") || base.endsWith(".spec.tsx")) {
      resolved = { glyph: "\uf0668", color: "#20c2e3" }
    } else if (base.endsWith(".d.ts")) {
      resolved = { glyph: "\ue628", color: "#d59858" }
    } else {
      const dotIdx = base.lastIndexOf(".")
      if (dotIdx !== -1) {
        const ext = base.slice(dotIdx + 1)
        resolved = EXTENSION_ICONS[ext]
      }
    }
  }

  const icon = resolved ?? DEFAULT_FILE_ICON
  if (!nerdIcons) {
    return { glyph: "", color: icon.color }
  }
  return icon
}

export function getFolderIcon(collapsed: boolean, folderName: string, nerdIcons = true): FileIcon {
  const leaf = folderName.split("/")[0]?.toLowerCase() ?? ""
  const color =
    SPECIAL_FOLDER_COLORS[leaf] ??
    (collapsed ? FOLDER_CLOSED_ICON.color : FOLDER_OPEN_ICON.color)
  if (!nerdIcons) {
    return { glyph: "", color }
  }
  return {
    glyph: collapsed ? FOLDER_CLOSED_ICON.glyph : FOLDER_OPEN_ICON.glyph,
    color,
  }
}

const NERD_FONT_FILE_RE = /nerd|NFM|NF-|SymbolsNerdFont/i

export function getTerminalKey(env: NodeJS.ProcessEnv = process.env): string {
  return (env.TERM_PROGRAM || env.TERM || "unknown").trim().toLowerCase()
}

function fileContainsNerdFont(filePath: string): boolean {
  try {
    return NERD_FONT_FILE_RE.test(readFileSync(filePath, "latin1"))
  } catch {
    return false
  }
}

export function detectNerdFontSupport(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
  home: string = homedir(),
): boolean {
  if (env.GITTY_ICONS === "0" || env.NERD_FONT === "0") return false
  if (env.GITTY_ICONS === "1" || env.NERD_FONT === "1") return true

  const termProgram = (env.TERM_PROGRAM ?? "").trim().toLowerCase()
  if (platform === "darwin") {
    if (termProgram === "apple_terminal") {
      return fileContainsNerdFont(join(home, "Library", "Preferences", "com.apple.Terminal.plist"))
    }
    if (termProgram === "iterm.app") {
      return fileContainsNerdFont(
        join(home, "Library", "Preferences", "com.googlecode.iterm2.plist"),
      )
    }
    if (termProgram === "vscode") {
      return (
        fileContainsNerdFont(
          join(home, "Library", "Application Support", "Code", "User", "settings.json"),
        ) ||
        fileContainsNerdFont(
          join(home, "Library", "Application Support", "Cursor", "User", "settings.json"),
        )
      )
    }
  }

  const termName = (env.TERM ?? "").trim().toLowerCase()
  if (!termProgram && (!termName || termName === "dumb" || termName === "linux")) return false

  const fontDirs =
    platform === "darwin"
      ? [join(home, "Library", "Fonts"), "/Library/Fonts"]
      : [join(home, ".local", "share", "fonts"), join(home, ".fonts")]
  for (const dir of fontDirs) {
    try {
      if (readdirSync(dir).some((f) => NERD_FONT_FILE_RE.test(f))) return true
    } catch {
      // ignore missing font directory
    }
  }
  return false
}

export interface GittyUserConfig {
  themeName?: string
  themeMode?: ThemeMode
  nerdIconsByTerm?: Record<string, boolean>
  commitGraphLayout?: CommitGraphLayout
  stashLayout?: CommitGraphLayout
}

export function resolveNerdIcons(
  config: GittyUserConfig,
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
  home: string = homedir(),
): boolean {
  if (!detectNerdFontSupport(env, platform, home)) return false
  const saved = config.nerdIconsByTerm?.[getTerminalKey(env)]
  if (typeof saved === "boolean") return saved
  return true
}

const CONFIG_DIR = join(homedir(), ".config", "gitty")
const CONFIG_FILE = join(CONFIG_DIR, "config.json")

export function loadUserConfig(): GittyUserConfig {
  const path =
    process.env.GITTY_CONFIG_PATH ?? (process.env.NODE_ENV === "test" ? null : CONFIG_FILE)
  if (!path) return {}
  try {
    const raw = readFileSync(path, "utf-8")
    return JSON.parse(raw) as GittyUserConfig
  } catch {
    return {}
  }
}

export function saveUserConfig(patch: Partial<GittyUserConfig>): void {
  const path =
    process.env.GITTY_CONFIG_PATH ?? (process.env.NODE_ENV === "test" ? null : CONFIG_FILE)
  if (!path) return
  try {
    const current = loadUserConfig()
    const next = { ...current, ...patch }
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, `${JSON.stringify(next, null, 2)}\n`, "utf-8")
  } catch {
    // ignore read-only home/sandbox
  }
}
