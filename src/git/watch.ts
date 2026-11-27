const WATCHED_GIT_FILES = new Set([
  ".git/index",
  ".git/HEAD",
  ".git/MERGE_HEAD",
  ".git/REBASE_HEAD",
  ".git/CHERRY_PICK_HEAD",
  ".git/REVERT_HEAD",
])

export function shouldHandleWatchEvent(filename: string | null | undefined): boolean {
  if (!filename) return true
  const normalized = filename.replace(/\\/g, "/").replace(/^\.\//, "")
  if (!normalized || normalized === ".git") return false
  if (/(^|\/)\.DS_Store$/.test(normalized)) return false
  if (/(^|\/)node_modules(\/|$)/.test(normalized)) return false
  if (normalized.startsWith(".git/")) {
    const gitSubPath = normalized.replace(/^\.git\/(?:modules\/[^/]+\/)+/, ".git/")
    return WATCHED_GIT_FILES.has(gitSubPath) || gitSubPath.startsWith(".git/refs/")
  }
  return true
}
