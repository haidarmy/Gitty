import { loadMergeState } from "./conflicts"
import { NotAGitRepoError, type RepoContext } from "./types"

export async function execGit(
  cwd: string,
  args: string[],
  opts?: { allowExitCodes?: number[]; readonly?: boolean; stdin?: string },
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  const readonly = opts?.readonly !== false
  const allowExitCodes = opts?.allowExitCodes ?? [0]
  const env = readonly ? { ...process.env, GIT_OPTIONAL_LOCKS: "0" } : process.env
  const proc = Bun.spawn(["git", ...args], {
    cwd,
    env,
    stdin: opts?.stdin !== undefined ? new TextEncoder().encode(opts.stdin) : undefined,
    stdout: "pipe",
    stderr: "pipe",
  })
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  if (!allowExitCodes.includes(exitCode)) {
    throw new Error(stderr.trim() || `git ${args[0]} failed (${exitCode})`)
  }
  return { stdout, stderr, exitCode }
}

export async function resolveRepo(cwd: string): Promise<RepoContext> {
  const top = await execGit(cwd, ["rev-parse", "--show-toplevel"], { allowExitCodes: [0, 128] })
  if (top.exitCode !== 0 || !top.stdout.trim()) {
    throw new NotAGitRepoError(cwd)
  }
  const root = top.stdout.trim()
  const [branchRes, shaRes, mergeState] = await Promise.all([
    execGit(root, ["rev-parse", "--abbrev-ref", "HEAD"], { allowExitCodes: [0, 128] }),
    execGit(root, ["rev-parse", "--short", "HEAD"], { allowExitCodes: [0, 128] }),
    loadMergeState(root),
  ])

  if (shaRes.exitCode !== 0 || !shaRes.stdout.trim()) {
    const sym = await execGit(root, ["symbolic-ref", "--short", "HEAD"], { allowExitCodes: [0, 128] })
    const branch = sym.exitCode === 0 && sym.stdout.trim() ? sym.stdout.trim() : "main"
    return {
      root,
      branch,
      headSha: "unborn",
      isDetached: false,
      hasCommits: false,
      mergeState,
    }
  }

  const headSha = shaRes.stdout.trim()
  const rawBranch = branchRes.stdout.trim() || "HEAD"
  const isDetached = rawBranch === "HEAD"
  return {
    root,
    branch: isDetached ? headSha : rawBranch,
    headSha,
    isDetached,
    hasCommits: true,
    mergeState,
  }
}
