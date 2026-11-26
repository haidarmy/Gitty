# Gitty

VSCode-inspired Git Diff TUI built with [OpenTUI](https://github.com/anomalyco/opentui) (`@opentui/react` + `@opentui/core` on Bun) using OpenCode's dark/light visual design language.

## Quick Start

```bash
bun install
bun run dev [path] [--ref <ref>]
```

### CLI Options

- `[path]` — Git repository directory (defaults to current working directory)
- `--ref <ref>` — Compare `<ref>...HEAD` on startup instead of working tree
- `-h`, `--help` — Print usage

### Scripts

- `bun run dev` / `bun run start` — Launch Gitty TUI
- `bun run typecheck` — Run `tsc --noEmit`
- `bun test` — Run unit, git integration, and TUI tests

## Features

- **VSCode Source Control Sidebar**: Collapsible `STAGED CHANGES`, `CHANGES`, and `UNTRACKED` sections with compacted folder tree (`tree`) or flat list (`list`) views and live `/` filter.
- **Side-by-Side & Unified Diffs**: Tree-sitter syntax-highlighted `<diff>` rendering with synchronized split scrolling, automatic narrow-terminal fallback (`< 100` cols), and line wrap toggle.
- **Hunk Navigation**: Jump directly between diff hunks with `]` / `[` (`n` / `N`).
- **Working Tree Staging & Discarding**: Stage/unstage individual files (`s` / `Space`), stage all (`S`), unstage all (`U`), or discard unstaged/untracked changes (`x` / `d`) with safety confirmation.
- **Ref Comparison Picker**: Press `c` to switch between live Working Tree, branches (`<branch>...HEAD`), and recent commits (`<sha>~1..<sha>`).
- **OpenCode Theme Palette**: Instant toggle (`t`) between OpenCode Dark and Light themes.

## Keybindings

| Key | Context | Action |
| --- | --- | --- |
| `j` / `Down`, `k` / `Up` | Sidebar / Diff | Move selection or scroll diff line-by-line |
| `h` / `Left`, `l` / `Right` | Sidebar / Diff | Collapse/expand folder or section, switch focus |
| `Enter` | Sidebar | Toggle section/folder or focus diff pane |
| `Tab` | Global | Switch active focus between Sidebar and Diff |
| `]` / `n`, `[` / `N` | Global | Jump to next / previous diff hunk |
| `Ctrl+d` / `Ctrl+u` | Diff | Scroll half page down / up |
| `PageDown` / `PageUp` | Diff | Scroll full page down / up |
| `g` / `G` | Diff | Scroll to top / bottom |
| `s` / `Space` | Working mode | Stage or unstage selected file |
| `S` (`Shift+s`) | Working mode | Stage all changes (`git add -A`) |
| `U` (`Shift+u`) | Working mode | Unstage all changes (`git reset`) |
| `x` / `d` | Working mode | Discard unstaged edits or delete untracked file (confirm modal) |
| `/` | Global | Open live file filter input |
| `c` | Global | Open branch / commit ref comparison picker |
| `v` | Global | Toggle `split` / `unified` diff view |
| `w` | Global | Toggle diff line wrapping (`none` / `char`) |
| `T` (`Shift+t`) | Global | Toggle sidebar `tree` / `list` view |
| `b` | Global | Toggle sidebar visibility |
| `t` | Global | Toggle OpenCode `dark` / `light` theme |
| `r` | Global | Refresh git status and active diff |
| `?` | Global | Toggle keyboard shortcuts help modal |
| `q` / `Ctrl+c` | Global | Quit Gitty |
