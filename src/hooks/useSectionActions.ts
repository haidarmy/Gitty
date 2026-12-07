import { useCallback } from "react"
import { stagePaths } from "../git/actions"
import { stashSection } from "../git/stash"
import type { FileSection, GitFileEntry } from "../git/types"
import type { RowActionId } from "../tree/rowActions"
import type { RefreshFiles } from "./useRepoFiles"
import type { SetOverlay, ShowToast } from "./types"
import { errorMessage } from "../tree/toast"

export interface UseSectionActionsOptions {
  repoRoot: string
  workingFiles: readonly GitFileEntry[]
  setOverlay: SetOverlay
  showToast: ShowToast
  refreshFiles: RefreshFiles
  reloadPatch: () => void
  handleUnstageAll: () => Promise<void>
}

export interface SectionActionsApi {
  handleSectionAction: (section: FileSection, id: RowActionId) => void
}

const plural = (count: number) => `${count} file${count === 1 ? "" : "s"}`

/** The inline icons on sidebar section headers. */
export function useSectionActions({
  repoRoot, workingFiles, setOverlay, showToast, refreshFiles, reloadPatch, handleUnstageAll,
}: UseSectionActionsOptions): SectionActionsApi {
  const run = useCallback(
    async (work: () => Promise<void>, done: string, failTitle: string) => {
      try {
        await work()
        await refreshFiles(true)
        reloadPatch()
        showToast(done, "success")
      } catch (err) {
        showToast(errorMessage(err), "error", failTitle)
      }
    },
    [refreshFiles, reloadPatch, showToast],
  )

  const handleSectionAction = useCallback(
    (section: FileSection, id: RowActionId) => {
      const entries = workingFiles.filter((f) => f.section === section)
      if (entries.length === 0 || section === "conflicts") return
      const paths = entries.map((f) => f.path)
      if (id === "unstage") {
        void handleUnstageAll()
      } else if (id === "discard" && section !== "staged") {
        setOverlay({ kind: "discard", entry: entries[0]!, entries })
      } else if (id === "stage") {
        void run(() => stagePaths(repoRoot, paths), `Staged ${plural(entries.length)}`, "Staging failed")
      } else if (id === "stash") {
        void run(() => stashSection(repoRoot, section, paths), `Stashed ${plural(entries.length)}`, "Stashing failed")
      }
    },
    [handleUnstageAll, repoRoot, run, setOverlay, workingFiles],
  )

  return { handleSectionAction }
}
