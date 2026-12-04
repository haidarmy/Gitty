# Gitty

Terminal Git Diff & Source Control TUI built with [OpenTUI](https://github.com/anomalyco/opentui) (`@opentui/react` + `@opentui/core` on Bun) using OpenCode's dark/light visual design language.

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

- **Side-by-Side & Unified Text Diffs**: Tree-sitter syntax-highlighted `<diff>` rendering with synchronized scrolling, automatic narrow-terminal fallback (`< 100` cols), and line-wrap toggle.
- **Binary Image Diffs**: PNG, JPEG, WebP, and first-frame GIF changes render before/after previews with dimensions and file sizes. Click `image auto` to cycle `auto`, Unicode blocks, Kitty, and Sixel rendering protocols.
- **Hunk Navigation**: Jump directly between diff hunks with `]` / `[` (`n` / `N`).
- **Working tree Staging & Discarding**: Stage/unstage individual files (`s` / `Space`), stage all (`S`), unstage all (`U`), or discard unstaged/untracked changes (`x` / `d`) with safety confirmation.
- **VSCode-Style Merge Conflict Resolution**: Dedicated `Merge changes` section for all unmerged git states (`UU`, `AA`, `DD`, `DU`, `UD`, `AU`, `UA`), inline CodeLens actions (`Accept Current`, `Accept Incoming`, `Accept Both`, `Accept Base` / `Swap Both`, plus bulk `All Current` / `All Incoming` / `All Both`), `v` toggle to a 3-way Merge Editor (`Incoming | Current` over live `Result`), `Cmd+z`/`Ctrl+z` undo, and manual `[Stage Resolved]` (`s`) confirmation.
- **Ref Comparison Picker**: Press `c` to switch between live Working tree, branches (`<branch>...HEAD`), and recent commits (`<sha>~1..<sha>`).
- **Commit Graph**: `Ctrl+g` opens searchable history for all refs (local and remote branches, tags, latest stash). It is a collapsible section at the bottom of the sidebar, under your changes, or a modal; switch with "Toggle commit graph layout" in the command palette. Compare with Working tree, copy hash/message, or check out / cherry-pick after confirmation.
- **Stash Management**: Press `z` to open the stash list: a collapsible `Stashes` section under the graph in the sidebar (drag its top line to resize), or a modal; switch with "Toggle stash layout" in the command palette. Expand a stash into its changed-file tree, search stashes and files, and open, apply, pop, rename, or drop with single keys (drop asks first). Click nested files to preview their diffs without closing the list; press `q` from stash or compare mode to return to working tree.
- **Submodule Repository Switcher**: Switch cleanly between the root repository and initialized submodules via `R` (`Shift+r`) or the `[repo] ▾` selector without mixing submodule files into the root panel.
- **OpenCode Theme Palette**: Instant toggle (`t`) between OpenCode Dark and Light themes.

## Keybindings

| Key | Context | Action |
| --- | --- | --- |
| `j` / `Down`, `k` / `Up` | Sidebar / Diff | Move selection or scroll diff line-by-line |
| `h` / `Left`, `l` / `Right` | Sidebar / Diff | Collapse/expand folder or section, switch focus |
| `Enter` | Sidebar | Toggle section/folder or focus diff pane |
| `Tab` | Global | Switch focus between Sidebar, Graph and Stashes (when open), and Diff |
| `]` / `n`, `[` / `N` | Global | Jump to next / previous diff hunk (or merge conflict) |
| `Ctrl+d` / `Ctrl+u` | Diff | Scroll half page down / up |
| `PageDown` / `PageUp` | Diff | Scroll full page down / up |
| `g` / `G` | Diff | Scroll to top / bottom |
| `s` / `Space` | Working mode | Stage or unstage selected file (or mark resolved conflict staged) |
| `S` (`Shift+s`) | Working mode | Stage all changes (`git add -A`) |
| `U` (`Shift+u`) | Working mode | Unstage all changes (`git reset`) |
| `x` / `d` | Working mode | Discard unstaged edits, delete untracked, or reset conflict markers (confirm modal) |
| `1` / `2` / `3` / `4` | Conflict file | Accept Current (`1`), Incoming (`2`), Both / Delete (`3`), or Base / Swap Both (`4`) |
| `m` / Right-click diff | Working mode | Open per-chunk stage / unstage / revert menu |
| `Cmd+z` / `Ctrl+z` | Working mode | Undo last chunk stage/unstage or conflict resolution |
| `e` | Global | Open active file in editor (`$VISUAL` / `$EDITOR`, `core.editor`, `code --wait`, or `vi`) |
| `f` | Global | Reveal active file in Finder (`open -g -R`), Explorer, or default file manager |
| `C` (`Shift+c`) | Working mode | Focus commit message box (`Enter` or click `✓ Commit`) |
| `Shift+Enter` / `Ctrl+j` | Commit message box | New line (the box grows; long lines wrap) |
| `/` | Global | Open live file filter input |
| `B` | Global | Switch branch (picker; also click the branch in the bottom bar) |
| `c` | Global | Open branch / commit ref comparison picker |
| `Ctrl+g` | Global | Open or close commit graph |
| `Enter` | Commit graph | View what the selected commit changed |
| `w` / `d` / `p` / `h` / `m` | Commit graph | Compare with Working tree / checkout / cherry-pick / copy hash / copy message |
| `/` | Commit graph | Search commits (`Enter` keeps results, `Esc` clears) |
| `Esc` | Commit graph | Sidebar: back to files. Modal: close |
| `z` | Global | Open or close the stash list |
| `Enter` | Stash list | Open the stash's changes (file: preview it, folder: expand) |
| `a` / `p` / `r` / `d` | Stash list | Apply / pop / rename / drop the selected stash |
| `←` / `→` | Stash list | Collapse / expand the stash or folder |
| `/` | Stash list | Search stashes and files (`Enter` keeps results, `Esc` clears) |
| `R` (`Shift+r`) | Global | Switch active repository / submodule |
| `v` | Global | Toggle `split` / `unified` diff view (or `inline` / `3-way` merge conflict view) |
| `w` | Global | Toggle diff line wrapping (`none` / `char`) |
| `T` (`Shift+t`) | Global | Toggle sidebar `list` / `tree` view (list is default) |
| `b` | Global | Toggle sidebar visibility |
| `t` | Global | Toggle OpenCode `dark` / `light` theme |
| `r` | Global | Refresh git status and active diff |
| `?` | Global | Open searchable command palette (its "Open settings" entry holds theme, icons, diff view, wrap, sidebar and layout options; `Enter` changes the highlighted one, `Esc` goes back) |
| `q` | Stash / compare mode | Return to working tree |
| `q` / `Ctrl+c` | Global | Quit Gitty |

## Known Issues

- **macOS `Reveal in Finder` window focus / double-click**: Running `Reveal in Finder` (`f` or right-click menu) can leave the terminal window unfocused (blurred) even with `open -g -R` (e.g., if Finder was already active or after closing a Finder window). On macOS terminals where unfocused windows forward hover (`mouseMoved`) and right-click but consume the first left-click to re-activate the window, hovering and opening the context menu still work while clicking a menu item takes two clicks (first click focuses the terminal window, second click triggers the item). Future fix: capture/restore the frontmost terminal app (`TERM_PROGRAM`) or handle window activation in the terminal host.
