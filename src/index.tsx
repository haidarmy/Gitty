#!/usr/bin/env bun
import { createCliRenderer, destroyTreeSitterClient } from "@opentui/core"
import { createRoot } from "@opentui/react"
import { resolve } from "node:path"
import { App } from "./App"
import { NotAGitRepoError, type DiffSource } from "./git/types"
import { execGit, resolveRepo } from "./git/exec"
import { loadUserConfig } from "./icons"
import { DEFAULT_THEME_NAME, getTheme } from "./theme"

/** Rex paints a background box on the terminal's final column one cell wider, so keep the panes
 * (and their overlay scrollbars) off that column there. Other terminals use the full width. */
function rightEdgeGutter(): number {
  const program = process.env.TERM_PROGRAM?.trim().toLowerCase()
  return program === "rex" || process.env.REX_SESSION ? 1 : 0
}

function printHelp(): void {
  process.stdout.write(
    [
      "Gitty — Terminal Git Diff & Source Control UI",
      "",
      "Usage:",
      "  gitty [dir] [--ref <ref>]",
      "",
      "Options:",
      "  [dir]          Target git repository directory (default: current directory)",
      "  --ref <ref>    Compare <ref>...HEAD on startup instead of working tree",
      "  -h, --help     Show this help message",
      "",
    ].join("\n"),
  )
}

interface ParsedCliArgs {
  targetDir: string
  ref?: string
  help: boolean
}

function parseArgs(argv: readonly string[]): ParsedCliArgs {
  let targetDir = process.cwd()
  let ref: string | undefined
  let help = false
  let positionalSet = false
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!
    if (arg === "-h" || arg === "--help") {
      help = true
    } else if (arg === "--ref") {
      const val = argv[++i]
      if (!val) {
        process.stderr.write("Error: --ref requires a branch, tag, or commit argument.\n")
        process.exit(1)
      }
      ref = val
    } else if (arg.startsWith("--ref=")) {
      ref = arg.slice("--ref=".length)
      if (!ref) {
        process.stderr.write("Error: --ref requires a branch, tag, or commit argument.\n")
        process.exit(1)
      }
    } else if (arg.startsWith("-")) {
      process.stderr.write(`Error: Unknown option '${arg}'. Run with --help for usage.\n`)
      process.exit(1)
    } else if (!positionalSet) {
      targetDir = resolve(arg)
      positionalSet = true
    }
  }

  return { targetDir, ref, help }
}

async function main(): Promise<void> {
  const { targetDir, ref, help } = parseArgs(process.argv.slice(2))
  if (help) {
    printHelp()
    process.exit(0)
  }

  let repo
  try {
    repo = await resolveRepo(targetDir)
  } catch (err) {
    if (err instanceof NotAGitRepoError) {
      process.stderr.write(`Error: ${targetDir} is not inside a git repository.\n`)
      process.exit(1)
    }
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`)
    process.exit(1)
  }

  let initialSource: DiffSource = { mode: "working" }
  if (ref) {
    const verify = await execGit(repo.root, ["rev-parse", "--verify", `${ref}^{commit}`], {
      allowExitCodes: [0, 128],
    })
    if (verify.exitCode !== 0) {
      process.stderr.write(`Error: Invalid git ref '${ref}'.\n`)
      process.exit(1)
    }
    initialSource = {
      mode: "ref",
      ref,
      range: `${ref}...HEAD`,
      label: `${ref}...HEAD`,
      kind: "branch",
    }
  }

  const savedConfig = loadUserConfig()
  const startupTheme = getTheme(
    savedConfig.themeName ?? DEFAULT_THEME_NAME,
    savedConfig.themeMode ?? "dark",
  )
  const renderer = await createCliRenderer({
    exitOnCtrlC: false,
    backgroundColor: startupTheme.background,
  })
  const root = createRoot(renderer)

  let shuttingDown = false
  const shutdown = async (): Promise<void> => {
    if (shuttingDown) return
    shuttingDown = true
    try {
      root.unmount()
      await destroyTreeSitterClient()
    } finally {
      if (!renderer.isDestroyed) {
        renderer.destroy()
      }
      await renderer.closed.catch(() => {})
    }
    process.exit(0)
  }

  process.once("SIGINT", () => {
    void shutdown()
  })
  process.once("SIGTERM", () => {
    void shutdown()
  })

  root.render(
    <App
      repo={repo}
      initialSource={initialSource}
      initialThemeName={savedConfig.themeName}
      initialTheme={savedConfig.themeMode}
      onExit={() => void shutdown()}
      rightGutter={rightEdgeGutter()}
    />,
  )
}

void main()
