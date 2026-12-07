import { useCallback, useRef, useState, type Dispatch, type SetStateAction } from "react"
import type { GitFileEntry } from "../git/types"
import type { ShowToast } from "./types"
import { errorMessage } from "../tree/toast"

function setMembership(setter: Dispatch<SetStateAction<Set<string>>>, value: string, included: boolean) {
  setter((prev) => {
    if (prev.has(value) === included) return prev
    const next = new Set(prev)
    if (included) next.add(value)
    else next.delete(value)
    return next
  })
}

export type LoadFiles = () => Promise<GitFileEntry[]>

export interface ExpandedFilesApi {
  expanded: Set<string>
  filesByKey: Record<string, GitFileEntry[]>
  loading: Set<string>
  /** Folder keys, `<key>:<dirPath>`. */
  collapsedDirs: Set<string>
  /** Forgets everything, for another repository. */
  reset: () => void
  /** Drops state of keys that no longer exist. */
  prune: (valid: ReadonlySet<string>) => void
  /** Opens the item and loads its files once; opening a loaded item costs nothing. */
  expand: (key: string, load: LoadFiles) => Promise<void>
  toggleExpanded: (key: string, load: LoadFiles) => Promise<void>
  toggleDir: (key: string, dirPath: string) => void
}

/** Which stashes or commits are expanded into their changed-file tree, and what is loaded for them. */
export function useExpandedFiles(showToast: ShowToast): ExpandedFilesApi {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const [filesByKey, setFilesByKey] = useState<Record<string, GitFileEntry[]>>({})
  const [loading, setLoading] = useState<Set<string>>(() => new Set())
  const [collapsedDirs, setCollapsedDirs] = useState<Set<string>>(() => new Set())
  const reqIdRef = useRef(0)

  const reset = useCallback(() => {
    reqIdRef.current++
    setExpanded(new Set())
    setFilesByKey({})
    setLoading(new Set())
    setCollapsedDirs(new Set())
  }, [])

  const prune = useCallback((valid: ReadonlySet<string>) => {
    setExpanded((prev) => {
      const next = new Set([...prev].filter((key) => valid.has(key)))
      return next.size === prev.size ? prev : next
    })
    setFilesByKey((prev) => {
      const entries = Object.entries(prev).filter(([key]) => valid.has(key))
      return entries.length === Object.keys(prev).length ? prev : Object.fromEntries(entries)
    })
    setCollapsedDirs((prev) => {
      const next = new Set([...prev].filter((dir) => valid.has(dir.slice(0, dir.indexOf(":")))))
      return next.size === prev.size ? prev : next
    })
  }, [])

  const expand = useCallback(
    async (key: string, load: LoadFiles) => {
      setMembership(setExpanded, key, true)
      if (filesByKey[key] || loading.has(key)) return

      const reqId = reqIdRef.current
      setMembership(setLoading, key, true)
      try {
        const entries = await load()
        if (reqId !== reqIdRef.current) return
        setFilesByKey((prev) => ({ ...prev, [key]: entries }))
      } catch (err) {
        if (reqId !== reqIdRef.current) return
        showToast(errorMessage(err), "error", "Loading files failed")
        setMembership(setExpanded, key, false)
      } finally {
        if (reqId === reqIdRef.current) setMembership(setLoading, key, false)
      }
    },
    [filesByKey, loading, showToast],
  )

  const toggleExpanded = useCallback(
    async (key: string, load: LoadFiles) => {
      if (expanded.has(key)) setMembership(setExpanded, key, false)
      else await expand(key, load)
    },
    [expand, expanded],
  )

  const toggleDir = useCallback((key: string, dirPath: string) => {
    const dir = `${key}:${dirPath}`
    setCollapsedDirs((prev) => {
      const next = new Set(prev)
      if (next.has(dir)) next.delete(dir)
      else next.add(dir)
      return next
    })
  }, [])

  return { expanded, filesByKey, loading, collapsedDirs, reset, prune, expand, toggleExpanded, toggleDir }
}
