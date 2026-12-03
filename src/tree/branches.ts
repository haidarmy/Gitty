import type { GitBranchItem } from "../git/types"

export function filterBranches(items: readonly GitBranchItem[], query: string): GitBranchItem[] {
  const q = query.trim().toLowerCase()
  if (!q) return [...items]
  return items.filter((b) => b.name.toLowerCase().includes(q) || b.detail.toLowerCase().includes(q))
}
