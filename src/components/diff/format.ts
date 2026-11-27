import type { BinaryImageSide } from "../../git/types"

export function splitDirBase(p: string): { dir: string; base: string } {
  const idx = p.lastIndexOf("/")
  if (idx === -1) return { dir: "", base: p }
  return { dir: p.slice(0, idx + 1), base: p.slice(idx + 1) }
}

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function formatImageMeta(side: BinaryImageSide, deltaBytes?: number): string {
  const dims = side.info
    ? `${side.info.width}×${side.info.height} · ${side.info.format.toUpperCase()} · `
    : ""
  const size = formatByteSize(side.byteSize)
  if (deltaBytes === undefined || deltaBytes === 0) return `${dims}${size}`
  const sign = deltaBytes > 0 ? "+" : "-"
  return `${dims}${size} (${sign}${formatByteSize(Math.abs(deltaBytes))})`
}
