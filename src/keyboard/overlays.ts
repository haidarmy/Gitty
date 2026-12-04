import { handleDialogKey } from "./dialog"
import {
  getChunkContextMenuItems,
  getFileContextMenuItems,
  getStashFileContextMenuItems,
} from "../components/overlays/ContextMenu"
import { saveUserConfig } from "../icons"
import { handleCommitGraphOverlayKey } from "./commitGraph"
import { handleSettingsKey } from "./settings"
import { handleStashOverlayKey } from "./stash"
import type { KeyEvent, KeyboardContext } from "./types"

export function handleOverlayKey(ctx: KeyboardContext, key: KeyEvent): boolean {
  const { overlay, setOverlay } = ctx

  if (handleCommitGraphOverlayKey(ctx, key)) return true
  if (handleSettingsKey(ctx, key)) return true

  if (overlay?.kind === "stash-file-context-menu") {
    key.preventDefault()
    const items = getStashFileContextMenuItems()
    if (key.name === "escape" || key.name === "q") {
      setOverlay(null)
      return true
    }
    if (key.name === "up" || key.name === "k") {
      setOverlay({ ...overlay, selectedIndex: (overlay.selectedIndex - 1 + items.length) % items.length })
      return true
    }
    if (key.name === "down" || key.name === "j") {
      setOverlay({ ...overlay, selectedIndex: (overlay.selectedIndex + 1) % items.length })
      return true
    }
    if (key.name === "return" || key.name === "enter" || key.name === "space") {
      const chosen = items[overlay.selectedIndex]
      if (chosen?.id === "apply-file") void ctx.stashes.applyStashFileChanges(overlay.entry)
      else if (chosen) ctx.handleContextMenuAction(overlay.entry, chosen.id)
      return true
    }
    if (key.name === "a") {
      void ctx.stashes.applyStashFileChanges(overlay.entry)
      return true
    }
    if (key.name === "c") {
      ctx.handleContextMenuAction(overlay.entry, "copy-relative-path")
      return true
    }
    return true
  }

  if (overlay?.kind === "context-menu") {
    key.preventDefault()
    const items = getFileContextMenuItems(overlay.entry)
    if (key.name === "escape" || key.name === "q") {
      setOverlay(null)
      return true
    }
    if (key.name === "up" || key.name === "k") {
      setOverlay({
        ...overlay,
        selectedIndex: (overlay.selectedIndex - 1 + items.length) % items.length,
      })
      return true
    }
    if (key.name === "down" || key.name === "j") {
      setOverlay({
        ...overlay,
        selectedIndex: (overlay.selectedIndex + 1) % items.length,
      })
      return true
    }
    if (key.name === "return" || key.name === "enter" || key.name === "space") {
      const chosen = items[overlay.selectedIndex]
      if (chosen) ctx.handleContextMenuAction(overlay.entry, chosen.id)
      return true
    }
    if (key.name === "1") {
      const curItem = items.find((i) => i.id === "accept-current")
      if (curItem) ctx.handleContextMenuAction(overlay.entry, curItem.id)
      return true
    }
    if (key.name === "2") {
      const incItem = items.find((i) => i.id === "accept-incoming")
      if (incItem) ctx.handleContextMenuAction(overlay.entry, incItem.id)
      return true
    }
    if (key.name === "s") {
      const stageItem = items.find((i) => i.id === "stage" || i.id === "unstage")
      if (stageItem) ctx.handleContextMenuAction(overlay.entry, stageItem.id)
      return true
    }
    if (key.name === "x" || key.name === "d") {
      const discardItem = items.find((i) => i.id === "discard")
      if (discardItem) ctx.handleContextMenuAction(overlay.entry, discardItem.id)
      return true
    }
    if (key.name === "e" || key.name === "f") {
      const target = items.find((i) => i.id === (key.name === "e" ? "open-editor" : "reveal"))
      if (target) ctx.handleContextMenuAction(overlay.entry, target.id)
      return true
    }
    if (key.name === "c") {
      ctx.handleContextMenuAction(overlay.entry, "copy-relative-path")
      return true
    }
    return true
  }

  if (overlay?.kind === "chunk-menu") {
    key.preventDefault()
    const items = getChunkContextMenuItems(overlay.entry)
    if (key.name === "escape" || key.name === "q") {
      setOverlay(null)
      return true
    }
    if (key.name === "up" || key.name === "k") {
      setOverlay({
        ...overlay,
        selectedIndex: (overlay.selectedIndex - 1 + items.length) % items.length,
      })
      return true
    }
    if (key.name === "down" || key.name === "j") {
      setOverlay({
        ...overlay,
        selectedIndex: (overlay.selectedIndex + 1) % items.length,
      })
      return true
    }
    if (key.name === "return" || key.name === "enter" || key.name === "space") {
      const chosen = items[overlay.selectedIndex]
      if (chosen) void ctx.handleChunkMenuAction(overlay.entry, overlay.chunk, chosen.id)
      return true
    }
    if (key.name === "s") {
      const stageItem = items.find((i) => i.id === "stage" || i.id === "unstage")
      if (stageItem) void ctx.handleChunkMenuAction(overlay.entry, overlay.chunk, stageItem.id)
      return true
    }
    if (key.name === "x" || key.name === "d" || key.name === "r") {
      const discardItem = items.find((i) => i.id === "discard")
      if (discardItem) void ctx.handleChunkMenuAction(overlay.entry, overlay.chunk, discardItem.id)
      return true
    }
    if (key.name === "e" || key.name === "f") {
      const target = items.find((i) => i.id === (key.name === "e" ? "open-editor" : "reveal"))
      if (target) void ctx.handleChunkMenuAction(overlay.entry, overlay.chunk, target.id)
      return true
    }
    return true
  }

  if (overlay?.kind === "discard") {
    handleDialogKey(key, overlay.choice, (choice) => setOverlay({ ...overlay, choice }),
      () => void ctx.handleConfirmDiscard(), () => setOverlay(null))
    return true
  }

  if (overlay?.kind === "help") {
    if (key.name === "escape") {
      key.preventDefault()
      setOverlay(null)
      return true
    }
    if (key.name === "up" || key.name === "kpup") {
      key.preventDefault()
      ctx.setCommandSelectedIndex((idx) => Math.max(0, idx - 1))
      return true
    }
    if (key.name === "down" || key.name === "kpdown") {
      key.preventDefault()
      ctx.setCommandSelectedIndex((idx) =>
        Math.min(Math.max(0, ctx.filteredCommands.length - 1), idx + 1),
      )
      return true
    }
    if (key.name === "return" || key.name === "enter") {
      key.preventDefault()
      const chosen = ctx.filteredCommands[ctx.commandSelectedIndex]
      if (chosen) ctx.executeCommand(chosen.id)
      return true
    }
    return true
  }

  if (overlay?.kind === "ref-picker") {
    if (key.name === "escape") {
      key.preventDefault()
      setOverlay(null)
      return true
    }
    if (key.name === "up") {
      key.preventDefault()
      ctx.setRefSelectedIndex((idx) => Math.max(0, idx - 1))
      return true
    }
    if (key.name === "down") {
      key.preventDefault()
      ctx.setRefSelectedIndex((idx) =>
        Math.min(Math.max(0, ctx.refOptions.length - 1), idx + 1),
      )
      return true
    }
    if (key.name === "return" || key.name === "enter") {
      key.preventDefault()
      const opt = ctx.refOptions[ctx.refSelectedIndex]
      if (opt) ctx.handleSelectRefOption(opt)
      return true
    }
    return true
  }

  if (overlay?.kind === "branch-picker") {
    const { branches } = ctx
    if (key.name === "escape") {
      key.preventDefault()
      setOverlay(null)
      return true
    }
    if (key.name === "up") {
      key.preventDefault()
      branches.setBranchSelectedIndex((idx) => Math.max(0, idx - 1))
      return true
    }
    if (key.name === "down") {
      key.preventDefault()
      branches.setBranchSelectedIndex((idx) => Math.min(Math.max(0, branches.branchOptions.length - 1), idx + 1))
      return true
    }
    if (key.name === "return" || key.name === "enter") {
      key.preventDefault()
      const chosen = branches.branchOptions[branches.branchSelectedIndex]
      if (chosen) void branches.handleSelectBranch(chosen)
      return true
    }
    return true
  }

  if (overlay?.kind === "repo-picker") {
    if (key.name === "escape") {
      key.preventDefault()
      setOverlay(null)
      return true
    }
    if (key.name === "up") {
      key.preventDefault()
      ctx.setRepoSelectedIndex((idx) => Math.max(0, idx - 1))
      return true
    }
    if (key.name === "down") {
      key.preventDefault()
      ctx.setRepoSelectedIndex((idx) =>
        Math.min(Math.max(0, ctx.filteredWorkspaceRepos.length - 1), idx + 1),
      )
      return true
    }
    if (key.name === "return" || key.name === "enter") {
      key.preventDefault()
      const chosen = ctx.filteredWorkspaceRepos[ctx.repoSelectedIndex]
      if (chosen) ctx.handleSelectRepo(chosen)
      return true
    }
    return true
  }

  if (overlay?.kind === "theme-picker") {
    if (key.name === "escape") {
      key.preventDefault()
      ctx.setThemeName(overlay.previousTheme)
      setOverlay(null)
      return true
    }
    if (key.name === "up") {
      key.preventDefault()
      const nextIdx = Math.max(0, ctx.themeSelectedIndex - 1)
      ctx.setThemeSelectedIndex(nextIdx)
      const preview = ctx.filteredThemes[nextIdx]
      if (preview) ctx.setThemeName(preview)
      return true
    }
    if (key.name === "down") {
      key.preventDefault()
      const nextIdx = Math.min(
        Math.max(0, ctx.filteredThemes.length - 1),
        ctx.themeSelectedIndex + 1,
      )
      ctx.setThemeSelectedIndex(nextIdx)
      const preview = ctx.filteredThemes[nextIdx]
      if (preview) ctx.setThemeName(preview)
      return true
    }
    if (key.name === "return" || key.name === "enter") {
      key.preventDefault()
      const chosen = ctx.filteredThemes[ctx.themeSelectedIndex]
      if (chosen) {
        ctx.setThemeName(chosen)
        saveUserConfig({ themeName: chosen })
        ctx.showToast(`Theme: ${chosen} (${ctx.themeMode})`)
      }
      setOverlay(null)
      return true
    }
    return true
  }

  if (handleStashOverlayKey(ctx, key)) return true

  return false
}

export function handleInputModeKey(ctx: KeyboardContext, key: KeyEvent): boolean {
  if (ctx.filterOpen) {
    if (key.name === "escape") {
      key.preventDefault()
      if (ctx.filterQuery.length > 0) {
        ctx.setFilterQuery("")
      }
      ctx.blurInputs()
      return true
    }
    if (key.name === "return" || key.name === "enter") {
      key.preventDefault()
      ctx.blurInputs()
      ctx.setFocusPane("sidebar")
      return true
    }
    if (key.name === "up") {
      key.preventDefault()
      ctx.moveSidebarSelection(-1)
      return true
    }
    if (key.name === "down") {
      key.preventDefault()
      ctx.moveSidebarSelection(1)
      return true
    }
    return true
  }

  if (ctx.commitFocused) {
    // Down moves between lines of a multi-line message instead of leaving it.
    const leaveDown = key.name === "down" && !ctx.commitMessage.includes("\n")
    if (key.name === "escape" || key.name === "tab" || leaveDown) {
      key.preventDefault()
      ctx.blurInputs()
      ctx.setFocusPane(key.name === "tab" ? "diff" : "sidebar")
    }
    return true
  }

  return false
}
