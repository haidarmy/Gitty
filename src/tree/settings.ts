export type SettingId =
  | "theme-picker"
  | "toggle-theme-mode"
  | "toggle-icons"
  | "toggle-view"
  | "toggle-wrap"
  | "toggle-tree"
  | "toggle-sidebar"
  | "toggle-commit-graph-layout"
  | "toggle-stash-layout"

export type SettingSection = "Appearance" | "Diff" | "Layout"

export interface SettingItem {
  id: SettingId
  section: SettingSection
  label: string
  /** Key that does the same outside the menu, shown dimmed. */
  shortcut: string
}

export const SETTING_ITEMS: readonly SettingItem[] = [
  { id: "theme-picker", section: "Appearance", label: "Theme", shortcut: "p" },
  { id: "toggle-theme-mode", section: "Appearance", label: "Theme mode (dark / light)", shortcut: "t" },
  { id: "toggle-icons", section: "Appearance", label: "Icons (Nerd Font / Unicode)", shortcut: "i" },
  { id: "toggle-view", section: "Diff", label: "Diff view (split / unified)", shortcut: "v" },
  { id: "toggle-wrap", section: "Diff", label: "Line wrap (none / char)", shortcut: "w" },
  { id: "toggle-tree", section: "Layout", label: "Sidebar files (list / tree)", shortcut: "T" },
  { id: "toggle-sidebar", section: "Layout", label: "Sidebar visibility", shortcut: "b" },
  { id: "toggle-commit-graph-layout", section: "Layout", label: "Commit graph (sidebar / modal)", shortcut: "" },
  { id: "toggle-stash-layout", section: "Layout", label: "Stashes (sidebar / modal)", shortcut: "" },
]

export function filterSettings(query: string, supportsNerdFonts: boolean): SettingItem[] {
  const q = query.trim().toLowerCase()
  return SETTING_ITEMS.filter(
    (item) =>
      (supportsNerdFonts || item.id !== "toggle-icons") &&
      (!q || item.label.toLowerCase().includes(q) || item.section.toLowerCase().includes(q)),
  )
}

/** Current value shown beside each setting. */
export interface SettingValues {
  themeName: string
  themeMode: string
  nerdIcons: boolean
  diffView: string
  wrapMode: string
  sidebarFiles: string
  sidebarVisible: boolean
  commitGraphLayout: string
  stashLayout: string
}

export function settingValue(id: SettingId, v: SettingValues): string {
  switch (id) {
    case "theme-picker": return v.themeName
    case "toggle-theme-mode": return v.themeMode
    case "toggle-icons": return v.nerdIcons ? "Nerd Font" : "Unicode"
    case "toggle-view": return v.diffView
    case "toggle-wrap": return v.wrapMode
    case "toggle-tree": return v.sidebarFiles
    case "toggle-sidebar": return v.sidebarVisible ? "shown" : "hidden"
    case "toggle-commit-graph-layout": return v.commitGraphLayout
    case "toggle-stash-layout": return v.stashLayout
  }
}
