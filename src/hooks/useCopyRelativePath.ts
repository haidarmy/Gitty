import { createClipboard, createHostClipboard, createRendererClipboardAdapter, type CliRenderer } from "@opentui/core"
import { useCallback, useEffect, useRef } from "react"
import type { GitFileEntry } from "../git/types"
import type { ShowToast } from "./types"

export function useCopyRelativePath(renderer: CliRenderer, showToast: ShowToast) {
  const clipboardRef = useRef<ReturnType<typeof createClipboard> | null>(null)
  useEffect(() => () => { void clipboardRef.current?.dispose() }, [])

  return useCallback((entry: GitFileEntry) => {
    if (!clipboardRef.current) {
      clipboardRef.current = createClipboard({
        host: createHostClipboard(),
        terminal: createRendererClipboardAdapter({
          capabilities: renderer.capabilities,
          copyToClipboardOSC52: (text, target) => {
            try { return renderer.copyToClipboardOSC52(text, target) }
            catch { return false }
          },
          clearClipboardOSC52: (target) => {
            try { return renderer.clearClipboardOSC52(target) }
            catch { return false }
          },
        }),
      })
    }
    void clipboardRef.current.writeText(entry.path, { destination: "best-available" })
      .then((res) => {
        if (res.host.status === "written" || res.terminal.status === "attempted") {
          showToast(`Copied ${entry.path}`)
        } else {
          showToast("Clipboard copy unavailable", "error")
        }
      })
      .catch((err) => {
        showToast(err instanceof Error ? err.message : String(err), "error")
      })
  }, [renderer, showToast])
}
