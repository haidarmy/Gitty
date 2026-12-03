import type { CliRenderer } from "@opentui/core"
import { useEffect } from "react"

/** The terminal tab title: the app and the repository, nothing longer. */
export function terminalTitle(repoName: string): string {
  return repoName ? `Gitty · ${repoName}` : "Gitty"
}

export function useTerminalTitle(renderer: CliRenderer, repoName: string): void {
  useEffect(() => {
    // The title is cosmetic: a terminal or renderer that cannot set it must not break the app.
    try {
      renderer.setTerminalTitle(terminalTitle(repoName))
    } catch {
      /* title not supported here */
    }
  }, [renderer, repoName])
}
