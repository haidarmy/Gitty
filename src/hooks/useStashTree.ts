import { useCallback, useRef, useState, type Dispatch, type SetStateAction } from "react"
import { loadStashFiles, stashSource } from "../git/stash"
import type { GitFileEntry, GitStashItem } from "../git/types"
import type { ShowToast } from "./types"

function setMembership(setter: Dispatch<SetStateAction<Set<string>>>, value: string, included: boolean) {
  setter((prev) => {
    if (prev.has(value) === included) return prev
    const next = new Set(prev)
    if (included) next.add(value)
    else next.delete(value)
    return next
  })
}

export interface StashTreeApi {
  expandedStashes: Set<string>
  stashFilesByOid: Record<string, GitFileEntry[]>
  loadingStashOids: Set<string>
  collapsedStashDirs: Set<string>
  /** Forgets everything, for another repository. */
  reset: () => void
  /** Drops state of stashes that no longer exist. */
  prune: (loaded: readonly GitStashItem[]) => void
  toggleStashExpanded: (stash: GitStashItem) => Promise<void>
  toggleStashDir: (oid: string, dirPath: string) => void
}

/** Which stashes are expanded into their changed-file tree, and what is loaded for them. */
export function useStashTree(repoRoot: string, showToast: ShowToast): StashTreeApi {
  const [expandedStashes, setExpandedStashes] = useState<Set<string>>(() => new Set())
  const [stashFilesByOid, setStashFilesByOid] = useState<Record<string, GitFileEntry[]>>({})
  const [loadingStashOids, setLoadingStashOids] = useState<Set<string>>(() => new Set())
  const [collapsedStashDirs, setCollapsedStashDirs] = useState<Set<string>>(() => new Set())
  const filesReqIdRef = useRef(0)

  const reset = useCallback(() => {
    filesReqIdRef.current++
    setExpandedStashes(new Set())
    setStashFilesByOid({})
    setLoadingStashOids(new Set())
    setCollapsedStashDirs(new Set())
  }, [])

  const prune = useCallback((loaded: readonly GitStashItem[]) => {
    const valid = new Set(loaded.map((stash) => stash.oid))
    setExpandedStashes((prev) => {
      const next = new Set([...prev].filter((oid) => valid.has(oid)))
      return next.size === prev.size ? prev : next
    })
    setStashFilesByOid((prev) => {
      const entries = Object.entries(prev).filter(([oid]) => valid.has(oid))
      return entries.length === Object.keys(prev).length ? prev : Object.fromEntries(entries)
    })
    setCollapsedStashDirs((prev) => {
      const next = new Set([...prev].filter((key) => valid.has(key.slice(0, key.indexOf(":")))))
      return next.size === prev.size ? prev : next
    })
  }, [])

  const toggleStashExpanded = useCallback(
    async (stash: GitStashItem) => {
      if (expandedStashes.has(stash.oid)) {
        setMembership(setExpandedStashes, stash.oid, false)
        return
      }
      setMembership(setExpandedStashes, stash.oid, true)
      if (stashFilesByOid[stash.oid] || loadingStashOids.has(stash.oid)) return

      const reqId = filesReqIdRef.current
      setMembership(setLoadingStashOids, stash.oid, true)
      try {
        const entries = await loadStashFiles(repoRoot, stashSource(stash))
        if (reqId !== filesReqIdRef.current) return
        setStashFilesByOid((prev) => ({ ...prev, [stash.oid]: entries }))
      } catch (err) {
        if (reqId !== filesReqIdRef.current) return
        showToast(err instanceof Error ? err.message : String(err), "error")
        setMembership(setExpandedStashes, stash.oid, false)
      } finally {
        if (reqId === filesReqIdRef.current) setMembership(setLoadingStashOids, stash.oid, false)
      }
    },
    [expandedStashes, loadingStashOids, repoRoot, showToast, stashFilesByOid],
  )

  const toggleStashDir = useCallback((oid: string, dirPath: string) => {
    const key = `${oid}:${dirPath}`
    setCollapsedStashDirs((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }, [])

  return { expandedStashes, stashFilesByOid, loadingStashOids, collapsedStashDirs, reset, prune, toggleStashExpanded, toggleStashDir }
}
