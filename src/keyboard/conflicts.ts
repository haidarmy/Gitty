import { isPlain, isShift, type KeyEvent, type KeyboardContext } from "./types"

export function handleConflictKey(ctx: KeyboardContext, key: KeyEvent): boolean {
  if (
    ctx.source.mode !== "working" ||
    ctx.activeEntry?.section !== "conflicts" ||
    !ctx.conflict.conflictFile
  ) {
    return false
  }

  const cf = ctx.conflict.conflictFile
  const isNonMarker =
    cf.binary ||
    !cf.worktreeExists ||
    (!["UU", "AA"].includes(cf.conflictCode) && cf.parsed.regions.length === 0)

  if (isPlain(key, "1")) {
    if (isNonMarker) {
      void ctx.conflict.resolveNonMarker("current")
    } else {
      void ctx.conflict.resolveConflict(ctx.conflict.conflictIndex, "current")
    }
    return true
  }

  if (isPlain(key, "2")) {
    if (isNonMarker) {
      void ctx.conflict.resolveNonMarker("incoming")
    } else {
      void ctx.conflict.resolveConflict(ctx.conflict.conflictIndex, "incoming")
    }
    return true
  }

  if (isPlain(key, "3")) {
    if (isNonMarker) {
      void ctx.conflict.resolveNonMarker("delete")
    } else {
      void ctx.conflict.resolveConflict(ctx.conflict.conflictIndex, "both")
    }
    return true
  }

  if (isPlain(key, "4")) {
    if (isNonMarker) {
      void ctx.conflict.resolveNonMarker("base")
    } else {
      const region = cf.parsed.regions[ctx.conflict.conflictIndex]
      void ctx.conflict.resolveConflict(
        ctx.conflict.conflictIndex,
        region?.baseLines !== undefined ? "base" : "both-reverse",
      )
    }
    return true
  }

  if (isPlain(key, "v")) {
    ctx.conflict.toggleConflictView()
    return true
  }

  if (key.sequence === "]" || isPlain(key, "n")) {
    ctx.conflict.jumpConflict(1)
    return true
  }

  if (key.sequence === "[" || isShift(key, "n")) {
    ctx.conflict.jumpConflict(-1)
    return true
  }

  return false
}
