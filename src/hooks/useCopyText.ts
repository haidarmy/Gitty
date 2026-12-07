import { createClipboard, createHostClipboard, createRendererClipboardAdapter, type CliRenderer } from "@opentui/core"
import { useCallback, useEffect, useRef } from "react"
import type { ShowToast } from "./types"
import { errorMessage } from "../tree/toast"

export function useCopyText(renderer: CliRenderer, showToast: ShowToast) {
  const clipboardRef = useRef<ReturnType<typeof createClipboard> | null>(null)
  useEffect(() => () => { void clipboardRef.current?.dispose() }, [])

  return useCallback((text: string, successMessage: string) => {
    if (!clipboardRef.current) {
      clipboardRef.current = createClipboard({
        host: createHostClipboard(),
        terminal: createRendererClipboardAdapter({
          capabilities: renderer.capabilities,
          copyToClipboardOSC52: (value, target) => {
            try { return renderer.copyToClipboardOSC52(value, target) }
            catch { return false }
          },
          clearClipboardOSC52: (target) => {
            try { return renderer.clearClipboardOSC52(target) }
            catch { return false }
          },
        }),
      })
    }
    void clipboardRef.current.writeText(text, { destination: "best-available" })
      .then((res) => {
        if (res.host.status === "written" || res.terminal.status === "attempted") {
          showToast(successMessage)
        } else {
          showToast("Clipboard copy unavailable", "error")
        }
      })
      .catch((err) => {
        showToast(errorMessage(err), "error", "Copy failed")
      })
  }, [renderer, showToast])
}
