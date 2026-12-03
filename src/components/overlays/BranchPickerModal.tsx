import type { BranchPickerApi } from "../../hooks/useBranchPicker"
import type { Theme } from "../../theme"
import { truncateMiddle } from "../../tree/text"
import { ActiveDot } from "../ui/ActiveDot"
import { PickerModal } from "./PickerModal"

export interface BranchPickerModalProps {
  api: BranchPickerApi
  termWidth: number
  termHeight: number
  theme: Theme
  onClose: () => void
}

export function BranchPickerModal({ api, termWidth, termHeight, theme, onClose }: BranchPickerModalProps) {
  return (
    <PickerModal
      title="Switch branch"
      hint="esc"
      theme={theme}
      termWidth={termWidth}
      termHeight={termHeight}
      minWidth={40}
      maxWidth={72}
      maxHeight={Math.min(20, Math.max(10, termHeight - 4))}
      search={{ value: api.branchQuery, placeholder: "filter branches…", onChange: api.setBranchQuery }}
      groups={[{ items: api.branchOptions }]}
      idOf={(b) => `${b.remote ? "remote" : "local"}:${b.name}`}
      rowIdPrefix="branch:"
      selectedIndex={api.branchSelectedIndex}
      onHoverIndex={api.setBranchSelectedIndex}
      onSelect={(b) => void api.handleSelectBranch(b)}
      onClose={onClose}
      emptyText={api.loadingBranches ? "Loading branches…" : "No matching branches"}
      renderRow={(b, selected, width) => {
        const dim = selected ? theme.backgroundPanel : theme.textMuted
        const detailWidth = Math.max(10, Math.floor(width * 0.34))
        return (
          <>
            <text selectable={false}>
              <ActiveDot theme={theme} active={b.current} selected={selected} />
              <span fg={selected ? theme.backgroundPanel : theme.text}>
                {truncateMiddle(b.name, Math.floor(width * 0.52))}
              </span>
              {b.remote ? <span fg={dim}>{" remote"}</span> : null}
            </text>
            <text selectable={false} fg={dim}>
              {truncateMiddle(b.detail, detailWidth).padStart(detailWidth)}
            </text>
          </>
        )
      }}
    />
  )
}
