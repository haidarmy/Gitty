import { existsSync, readFileSync, realpathSync } from "node:fs"
import { basename, join, relative } from "node:path"
import { execGit, resolveRepo } from "./exec"
import type { RepoContext, WorkspaceRepo } from "./types"

const superRootCache = new Map<string, string>()

async function resolveSuperRoot(startRoot: string): Promise<string> {
  const cached = superRootCache.get(startRoot)
  if (cached) return cached
  let superRoot = realpathSync(startRoot)
  for (let depth = 0; depth < 8; depth++) {
    const res = await execGit(superRoot, ["rev-parse", "--show-superproject-working-tree"], {
      allowExitCodes: [0, 128],
    })
    const parent = res.stdout.trim()
    if (res.exitCode !== 0 || !parent) break
    superRoot = realpathSync(parent)
  }
  superRootCache.set(startRoot, superRoot)
  superRootCache.set(superRoot, superRoot)
  return superRoot
}

function readSubmodulePaths(parentRoot: string): string[] {
  const gitmodulesPath = join(parentRoot, ".gitmodules")
  if (!existsSync(gitmodulesPath)) return []
  try {
    const content = readFileSync(gitmodulesPath, "utf8")
    const paths: string[] = []
    for (const line of content.split(/\r?\n/)) {
      const match = /^\s*path\s*=\s*(.+?)\s*$/.exec(line)
      if (match?.[1]) {
        const cleaned = match[1].replace(/^"(.*)"$/, "$1").trim()
        if (cleaned) paths.push(cleaned)
      }
    }
    return paths
  } catch {
    return []
  }
}

function discoverSubmoduleRoots(superRoot: string): string[] {
  const roots: string[] = [superRoot]
  const seen = new Set<string>([superRoot])

  const visit = (parentRoot: string): void => {
    for (const relPath of readSubmodulePaths(parentRoot)) {
      const candidate = join(parentRoot, relPath)
      if (!existsSync(join(candidate, ".git"))) continue
      try {
        const canonical = realpathSync(candidate)
        if (!seen.has(canonical)) {
          seen.add(canonical)
          roots.push(canonical)
          superRootCache.set(canonical, superRoot)
          visit(canonical)
        }
      } catch {
        // Ignore broken symlink or inaccessible submodule dir
      }
    }
  }

  visit(superRoot)
  return roots
}

async function loadQuickRepoStatus(root: string): Promise<{ repo: RepoContext; changedCount: number }> {
  const res = await execGit(
    root,
    ["status", "--porcelain=v2", "--branch", "-z", "-unormal"],
    { allowExitCodes: [0, 128] },
  )
  if (res.exitCode !== 0) {
    const fallback = await resolveRepo(root)
    return { repo: fallback, changedCount: 0 }
  }

  let oid = ""
  let head = ""
  let changedCount = 0
  const tokens = res.stdout.split("\0")
  let i = 0
  while (i < tokens.length) {
    const rec = tokens[i]
    if (!rec) {
      i++
      continue
    }
    if (rec.startsWith("# ")) {
      if (rec.startsWith("# branch.oid ")) {
        oid = rec.slice("# branch.oid ".length).trim()
      } else if (rec.startsWith("# branch.head ")) {
        head = rec.slice("# branch.head ".length).trim()
      }
      i++
      continue
    }
    const tag = rec[0]
    if (tag === "2") {
      changedCount++
      i += 2
    } else if (tag === "1" || tag === "u" || tag === "?") {
      changedCount++
      i += 1
    } else {
      i += 1
    }
  }

  const hasCommits = Boolean(oid && oid !== "(initial)")
  const headSha = hasCommits ? oid.slice(0, 7) : "unborn"
  const isDetached = head === "(detached)"
  const branch = isDetached ? headSha : head && head !== "(unknown)" ? head : "main"

  return {
    repo: {
      root,
      branch,
      headSha,
      isDetached,
      hasCommits,
    },
    changedCount,
  }
}

export async function loadWorkspaceRepos(startRoot: string): Promise<WorkspaceRepo[]> {
  const superRoot = await resolveSuperRoot(startRoot)
  const roots = discoverSubmoduleRoots(superRoot)
  const CONCURRENCY = 8
  const results = new Array<WorkspaceRepo>(roots.length)

  for (let offset = 0; offset < roots.length; offset += CONCURRENCY) {
    const slice = roots.slice(offset, offset + CONCURRENCY)
    await Promise.all(
      slice.map(async (rootPath, idx) => {
        const globalIdx = offset + idx
        const { repo, changedCount } = await loadQuickRepoStatus(rootPath)
        if (globalIdx === 0) {
          results[globalIdx] = {
            repo,
            label: basename(rootPath) || rootPath,
            kind: "root",
            changedCount,
          }
        } else {
          const rel = relative(superRoot, rootPath).replace(/\\/g, "/")
          results[globalIdx] = {
            repo,
            label: rel || basename(rootPath) || rootPath,
            kind: "submodule",
            changedCount,
          }
        }
      }),
    )
  }

  return results
}
