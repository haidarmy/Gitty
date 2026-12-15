# AGENTS.md

Agent guide for **Gitty** — a terminal Git diff / source-control TUI. Claude-specific entry point: [CLAUDE.md](./CLAUDE.md) (which just imports this file).

## Stack

Bun + TypeScript (`strict: true`) + React 19 rendered through `@opentui/react` on `@opentui/core`. No UI framework beyond OpenTUI, no third-party git/image/watcher libraries — native `Bun.spawn(["git", ...])`, `node:fs.watch`, and OpenTUI's `imageInfo()` only.

## Commands

```bash
bun install
bun run dev [path] [--ref <ref>]   # launch TUI
bun run typecheck                  # tsc --noEmit
bun test                           # tree + git + TUI tests
```

Both `bun run typecheck` and `bun test` must stay green. Never ship a change with a failing typecheck.

## Layout

| Path | Role |
| --- | --- |
| `src/index.tsx` | CLI entry: arg parsing, `resolveRepo`, renderer lifecycle, `shutdown()` |
| `src/App.tsx` | Wiring: theme/syntax style, state composition across hooks, delegates rendering to `components/layout` |
| `src/hooks/*` | `useRepoFiles` (files/patch + req counters), `useWorkspaceRepos` (submodules + watcher), `useChunkUndo`, `useSidebarNav`, `useCommitGraph` + `useCommitTree`, `useStashes` + `useStashTree` (both expand into files through `useExpandedFiles`), `useBranchPicker` (switch-branch picker), `useConflictResolution`, `useWorkingActions` + `useSectionActions` (the inline icons on section headers), `usePickers`, `useSidebarResize` (drag-to-resize, 24–60 cols), `useGraphResize` (one per sidebar section), `useKeyboardRouting`, `useToast` (the toast queue: a new toast replaces the shown one, hovering holds it) |
| `src/keyboard/*` | Per-mode key branches (`normal`, `overlays`, `commitGraph`, `stash`, `conflicts`) + shared `types`/`context` |
| `src/git/*` | Git data + mutations, no UI: `exec`, `status`, `patch`, `binary`, `refs`, `actions`, `watch`, `workspace`, `history`, `branches`, `stash`, `conflicts`, `types` |
| `src/tree/*` | Pure sidebar model + chunk math (`rows`, `rowActions`, `chunks`, `commitGraph`, `graphLayout` (lanes + colors, drawn from commit parents), `conflicts`, `settings`, `wordDiff`, `text`, `viewport` (keeps a scrolled view on its cursor), `toast` (queue model + `errorMessage`), `types`) — no renderer imports |
| `src/icons.ts`, `src/uiIcons.ts` | File and folder icons; interface icons (Codicons, Octicons on sidebar headers) that replace the Unicode glyphs when Nerd icons are on |
| `src/theme.ts` | `Theme` tokens, `THEME_FILES`, `getTheme`, `createSyntaxStyle` |
| `src/themes/*.json` | 34 bundled theme palettes (`opencode` is the default) |
| `src/components/ui/*` | `ScrollIndicator` + `useScrollThumb`: the one overlay scrollbar (native bars are disabled everywhere); `CommitGraphRow` / `StashRow` / `TreeChildRow`: rows shared by the sidebar sections and their modals (`TreeChildRow` is the folder, file and status line under an expanded commit or stash); `TextButton` / `KeyHint`: clickable word / bright key + dim label; `RowActions`: the icons on each Files section header; `DialogFrame`: confirm and input dialogs; `accentBar`: the `▌` marker; `useReachEnd`: loads the next page when a list is scrolled near its end; `LoadingLabel`: " loading…" after a title, with a spinner when Nerd icons are on; `Toast`: the floating top-right notice (`info`/`success`/`warning`/`error`, optional bold title, click to close), drawn above dialogs |
| `src/components/layout/*` | `AppView`, `MainWorkspace`, `OverlayStack`, `Footer` (the one bar: repo, branch, state as a muted hint-style label, key hints; fitted by `tree/statusBar`, which keeps a gap before the hints and never drops the state or the `? commands` hint), `StatusHints` |
| `src/components/sidebar/*` | `Sidebar` shell + `FilterBar`, `CommitBox`, `SidebarPanel` (collapsible, resizable section shell) with `CommitHistoryPane` and `StashPane`, `FileRow`, `SectionRow`, `colors` |
| `src/components/diff/*` | `DiffPane` shell + `FileHeader` (file arrows + path), `ChunkMarker` (accent bar in the margin beside the focused chunk), `ChunkStepper` (previous / position / next for chunks or conflicts), `DiffToolbar` (conflict and image options only; the name of a viewed commit, stash or comparison lives in the bottom bar; the sidebar list always shows the working tree, and picking a file there leaves the viewed source), `DiffMessage`, `ImageDiffPanel`, `format` |
| `src/components/overlays/*` | `PickerModal` (shared picker surface: frame, header, search, list, hover/scroll arbitration) + `CommandPalette`, `RepoPickerModal`, `ThemePickerModal`, `RefPickerModal`, `BranchPickerModal`, `DiscardConfirmModal`, `SettingsModal` (opened from the palette; options map to the palette commands they share, see `tree/settings`), `CommitGraphModal`, `StashPickerModal`, `CommitActionConfirmModal`, `ActionMenu` (the shared right-click menu: header, grouped rows with icons, thin rules between groups) used by `ContextMenu`, `StashContextMenu` and `CommitGraphContextMenu` |
| `test/*.test.ts(x)` | Unit, real-git integration (temp repos), and `testRender` TUI frames; shared harness in `test/helpers.ts` |

## Conventions

- **One `useKeyboard` call, in `src/hooks/useKeyboardRouting.ts`.** Components render; they never install `useKeyboard`. Per-mode branches live in `src/keyboard/{normal,overlays}.ts`; overlay precedence is decided in that single route — add new modal cases there, not in the component.
- **New popups compose `PickerModal`.** `src/components/overlays/PickerModal.tsx` owns the command-picker surface (frame, header, search row, list, hover/scroll arbitration) and is used by the palette, repo/ref/theme pickers and both context menus. Pass a `renderRow` for content; never hand-roll another absolute `box` + `scrollbox` list, and never re-add bare `onMouseOver` hover — the coordinate guard lives in `PickerModal`.
- **Sidebar width comes from `useSidebarResize`.** Drag starts on the sidebar's last column (`event.x >= width - 1`) and is tracked by handlers on the `AppView` root, because the pointer leaves the sidebar during the drag. `MainWorkspace` overlays a 1-column strip on that column: it shows `⇔` and tints it on hover, then starts the drag. Never hardcode a width.
- **Scrolling surfaces use `ScrollIndicator`.** Pass the same `scrollRef` to `<scrollbox verticalScrollbarOptions={{ visible: false }}>…` and the indicator; never re-enable a native bar. Thumb color comes from `theme.borderSubtle` / `theme.borderActive`, so it follows the theme.
- **No truthiness guards on `clearTimeout`/`clearInterval`.** Call them directly.
- **Preserve scroll + hunk state across refreshes.** `refreshFiles` runs on watcher events with `preserveSelection`; `loadedPatchKeyRef` decides whether to reset scroll/hunk index. Resetting on a same-file refresh is a bug.
- **Pure helpers go in `src/tree/*`.** Anything derivable from state without a renderer belongs there and gets a unit test.
- **Git access is argv-only** via `execGit` — never shell interpolation. Read-only paths pass `GIT_OPTIONAL_LOCKS=0`.
- **Flat look.** Background colors separate areas, not borders; `getTheme` keeps the four surface colors distinct (`separateSurfaces`); no `[brackets]` around labels or keys; titles and menu labels in sentence case (`Cherry pick`, not `Cherry Pick`), `…` rather than `...`. Use `TextButton`, `KeyHint` and `DialogFrame` instead of restyling text by hand.
- **Theme everything through `theme.*` tokens.** No hardcoded hex in components, no third-party editor branding.

## Rules (never break these)

1. **Green before done.** `bun run typecheck && bun test` passes. No `any`, no `@ts-ignore`, no `as unknown as` to silence the compiler.
2. **No new dependencies.** Bun stdlib, `node:*`, React, and OpenTUI only. Ask before adding anything to `package.json`.
3. **Git is argv-only.** Always `execGit(cwd, args, opts)` — never a shell string, and never inline `git add`/`git restore` in a UI handler.
4. **Never mutate the working tree from render code.** Staging, discarding, committing live in `src/git/*` functions called from `App.tsx` handlers, followed by `refreshFiles()`.
5. **Destructive actions require the confirm modal.** `discardFile` stays unreachable except through `DiscardConfirmModal`, and a `staged` entry still errors with `Unstage file before discarding`.
6. **Filesystem deletes stay inside the repo.** `discardFile` keeps its `resolved.startsWith(root + sep)` guard. Never drop it during a refactor.
7. **Cancel stale async work.** Every load checks its `filesReqIdRef` / `patchReqIdRef` counter before `setState`; the newest request wins. Skipping this makes patches flicker when arrowing fast.
8. **Cap unbounded reads.** `MAX_PATCH_LINES` (8000) truncates patches with `truncated: true`; `MAX_BINARY_PREVIEW_BYTES` (64 MiB) caps image reads. Don't lift a cap to "fix" one huge diff.
9. **Watcher stays throttled.** Debounce (~150 ms), coalesce in-flight refreshes, keep the polling fallback, and filter through `shouldHandleWatchEvent` so noisy churn can't loop.
10. **A new keybinding means three edits:** the handler in `src/keyboard/*.ts` (routed from `src/hooks/useKeyboardRouting.ts`), an entry in `COMMAND_ITEMS` (`src/components/overlays/CommandPalette.tsx`), and the table in `README.md`. Two out of three is a broken feature.
11. **Respect the theme contract.** Colors come from `theme.*` tokens or `src/themes/*.json` — never a hardcoded hex, never another editor's brand colors.
12. **Never commit ignored files.** `.agents/`, `.claude/`, `node_modules/`, `dist/` are local-only. Staging a broad glob (`git add -A`, `take("**")`) is exactly how they leaked into history before — stage explicit paths.
13. **Respect the size caps** in *Size & structure limits*: 300 lines component/screen, 400 module, 500 test. Nothing is over cap today — if a change would push a file past its cap, split first instead of growing it.

## Best practices

- **Smallest working diff.** Reuse existing helpers (`execGit`, `buildSidebarRows`, `truncateMiddle`, `shouldHandleWatchEvent`) before writing new ones. Delete what your change makes obsolete.
- **Derive, don't duplicate state.** If a value follows from `files`/`source`/`patch`, compute it. A second stored copy desyncs.
- **Keep pure logic in `src/tree/*`** (or a sibling pure module) with unit tests; leave `App.tsx` for wiring and keyboard routing.
- **One concern per commit**, conventional subject (`feat:`, `fix:`, `chore:`, `docs:`), body bullets for anything non-obvious.
- **Verify at the real surface.** TUI change → run `bun run dev` in a PTY and look at it. Report only what you observed; label guesses as unverified.
- **Regression test only for real bugs.** A live report earns one; tests that restate implementation don't.

## Size & structure limits

Hard caps. Exceeding one means split the file — not "it's fine for now".

| Kind | Cap | Largest today |
| --- | --- | --- |
| Module (`src/**/*.ts`) | 400 | `usePickers.ts` 395, `theme.ts` 392 |
| Component / screen (`src/App.tsx`, `src/components/**`) | 300 | `App.tsx` 290, `OverlayStack.tsx` 283 |
| Test file | 500 | `git.test.ts` 479 |
| Any file | 600 | — |

Nothing is currently over cap. Keep it that way: if a change would push a file past its cap, split first.

Rules that make the caps stick:

- **Grandfathered files may not grow.** Over-cap files must shrink or stay flat — extract before you add. A diff that pushes an over-cap file further over needs a split first.
- **One responsibility per file.** A single module holding five modals is the anti-pattern, not the model.
- **One component per file**, named export, `Props` interface exported alongside it. No barrel `index.ts` re-export files.
- **Extract any JSX block over ~40 lines** into a subcomponent — same file if it's private and used once, own file if reused or over ~80 lines.
- **Hooks out of components.** State + effects that exceed ~80 lines or serve one concern move to `src/hooks/*.ts` returning a typed object.
- **Split by responsibility, not by line count.** Three files that only call each other are worse than one clear 300-line module. The cap is a trigger to look, not a target to hit.

Decomposition target (reflected in the current tree — keep it that way):

```
src/App.tsx                    → wiring + layout only
src/git/{types,exec,status,patch,binary,refs,actions,watch,workspace}.ts
src/tree/{types,rows,chunks,text}.ts
src/hooks/                     → repo files, workspace repos, chunk undo, sidebar nav,
                                 working actions, pickers, keyboard routing
src/components/sidebar/        → Sidebar, FilterBar, FileRow, SectionRow, CommitBox, colors
src/components/diff/           → DiffPane, FileHeader, ChunkStepper, ImageDiffPanel, format
src/components/overlays/       → CommandPalette, RepoPickerModal, ThemePickerModal,
                                 RefPickerModal, DiscardConfirmModal, ContextMenu
```

No `index.ts` barrels anywhere except `src/index.tsx` (the CLI entry, not a re-export module).

## OpenTUI gotchas (learned the hard way)

- `scrollbox` calls `recheckHoverState()` after each render, so a stationary cursor receives synthetic `onMouseOver` events when rows slide under it. Use coordinate-guarded `onMouseMove` plus a short hover cooldown after keyboard navigation — otherwise arrow keys fight hover and selection sticks.
- Inputs hold focus only while mounted: `focused={true}` on a modal `<input>` steals arrows from global handlers; route keys explicitly instead of relying on focus alone.
- Images must render **outside** `<scrollbox>` — Kitty/Sixel output clips or z-fights inside it.
- `SyntaxStyle` from `createSyntaxStyle` is caller-owned: destroy the previous instance on theme switch and on unmount.
- Split view requires ≥ 100 columns of diff pane width; fall back to unified below that rather than compressing.
- Tests: `testRender(<App .../>, { width, height })`; `TERM=dumb` makes image protocol default to `blocks`. React `act(...)` warnings are expected noise in these tests.

## Tests

- `test/git.test.ts` builds real temp repos in `mkdtempSync` and cleans up in `afterEach` — do the same for any new git behavior; never mock git.
- `test/app.test.tsx` asserts on `captureCharFrame()` output and drives input through `setup.mockInput` / `setup.mockMouse`. Always `await setup.dispose()` in `finally`.
- Add a regression test for bugs that were reported live; skip tests that only restate implementation.
