import type { FileSection, FileStatus } from "../../git/types"
import type { Theme } from "../../theme"

export function sectionColor(section: FileSection, theme: Theme): string {
  if (section === "conflicts") return theme.error
  if (section === "staged") return theme.success
  if (section === "untracked") return theme.info
  return theme.primary
}

export function statusColor(status: FileStatus, theme: Theme): string {
  switch (status) {
    case "M":
      return theme.warning
    case "A":
    case "?":
      return theme.diffAdded
    case "D":
      return theme.diffRemoved
    case "R":
    case "C":
      return theme.secondary
    case "U":
      return theme.error
  }
}
