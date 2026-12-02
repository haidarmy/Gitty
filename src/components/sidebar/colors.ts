import type { FileStatus } from "../../git/types"
import type { Theme } from "../../theme"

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
