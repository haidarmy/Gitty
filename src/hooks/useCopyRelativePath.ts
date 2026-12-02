import { useCallback } from "react"
import type { CliRenderer } from "@opentui/core"
import type { GitFileEntry } from "../git/types"
import type { ShowToast } from "./types"
import { useCopyText } from "./useCopyText"

export function useCopyRelativePath(renderer: CliRenderer, showToast: ShowToast) {
  const copyText = useCopyText(renderer, showToast)
  return useCallback((entry: GitFileEntry) => {
    copyText(entry.path, `Copied ${entry.path}`)
  }, [copyText])
}
