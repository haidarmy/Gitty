import type { CliRenderer } from "@opentui/core"
import { useCallback, type RefObject } from "react"
import { openInEditor, revealInFileManager } from "../git/actions"
import type { GitFileEntry } from "../git/types"
import type { ShowToast } from "./types"
import { errorMessage } from "../tree/toast"

interface UseFileActionsOptions {
  root: string
  renderer: CliRenderer
  activeEntryRef: RefObject<GitFileEntry | undefined>
  refreshFiles: () => Promise<void>
  showToast: ShowToast
}

export function useFileActions({
  root,
  renderer,
  activeEntryRef,
  refreshFiles,
  showToast,
}: UseFileActionsOptions) {
  const handleOpenEditor = useCallback(async (targetEntry?: GitFileEntry) => {
    const entry = targetEntry ?? activeEntryRef.current
    if (!entry) return
    try {
      await openInEditor(root, entry.path, renderer)
      await refreshFiles()
    } catch (err) {
      showToast(errorMessage(err), "error", "Opening editor failed")
    }
  }, [activeEntryRef, refreshFiles, renderer, root, showToast])

  const handleRevealFile = useCallback(async (targetEntry?: GitFileEntry) => {
    const entry = targetEntry ?? activeEntryRef.current
    if (!entry) return
    try {
      await revealInFileManager(root, entry.path)
    } catch (err) {
      showToast(errorMessage(err), "error", "Revealing file failed")
    }
  }, [activeEntryRef, root, showToast])

  return { handleOpenEditor, handleRevealFile }
}
