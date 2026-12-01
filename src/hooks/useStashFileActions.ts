import { useCallback, useRef } from "react"
import { applyStashFile } from "../git/stash"
import type { DiffSource, GitFileEntry } from "../git/types"
import type { SetOverlay, ShowToast } from "./types"

export interface StashFileActionsApi {
  applyStashFileChanges: (entry: GitFileEntry) => Promise<void>
}

interface UseStashFileActionsOptions {
  repoRoot: string
  source: DiffSource
  setSource: (source: DiffSource) => void
  setOverlay: SetOverlay
  setNextPreferredId: (id: string | undefined) => void
  showToast: ShowToast
}

export function useStashFileActions({
  repoRoot,
  source,
  setSource,
  setOverlay,
  setNextPreferredId,
  showToast,
}: UseStashFileActionsOptions): StashFileActionsApi {
  const applyingRef = useRef(false)
  const applyStashFileChanges = useCallback(async (entry: GitFileEntry) => {
    if (source.mode !== "stash") {
      showToast("Apply File Changes only available in stash mode", "error")
      return
    }
    if (applyingRef.current) return
    applyingRef.current = true
    try {
      await applyStashFile(repoRoot, source, entry)
      setNextPreferredId(entry.id)
      setOverlay(null)
      setSource({ mode: "working" })
      showToast(`Applied ${entry.path} from ${source.ref}`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error")
    } finally {
      applyingRef.current = false
    }
  }, [repoRoot, setNextPreferredId, setOverlay, setSource, showToast, source])

  return { applyStashFileChanges }
}
