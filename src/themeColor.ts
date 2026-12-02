function parseRgba(hex: string): [number, number, number, number] {
  const s = hex.startsWith("#") ? hex.slice(1) : hex
  if (s.length === 3) {
    return [
      Number.parseInt(s[0]! + s[0]!, 16),
      Number.parseInt(s[1]! + s[1]!, 16),
      Number.parseInt(s[2]! + s[2]!, 16),
      1,
    ]
  }
  const r = Number.parseInt(s.slice(0, 2), 16)
  const g = Number.parseInt(s.slice(2, 4), 16)
  const b = Number.parseInt(s.slice(4, 6), 16)
  const a = s.length === 8 ? Number.parseInt(s.slice(6, 8), 16) / 255 : 1
  return [r, g, b, a]
}

function toHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
      .join("")
  )
}

function flattenHex(fg: string, bg: string): string {
  const [r, g, b, a] = parseRgba(fg)
  if (a >= 1) return toHex(r, g, b)
  const [br, bgc, bb] = parseRgba(bg)
  return toHex(br + (r - br) * a, bgc + (g - bgc) * a, bb + (b - bb) * a)
}

function mixHex(a: string, b: string, ratio: number): string {
  const [ar, ag, ab] = parseRgba(a)
  const [br, bg, bb] = parseRgba(b)
  return toHex(ar + (br - ar) * ratio, ag + (bg - ag) * ratio, ab + (bb - ab) * ratio)
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseRgba(hex)
  const chan = (v: number) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b)
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a)
  const lb = relativeLuminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

export function ensureLineNumberContrast(lineNum: string, textMuted: string, bg: string): string {
  return contrastRatio(lineNum, bg) >= 2.5 ? lineNum : textMuted
}

export function deriveWordDiffBg(
  lineBg: string,
  accent: string,
  text: string,
  surfaceBg: string,
): string {
  const flatBg = flattenHex(lineBg, surfaceBg)
  const flatAccent = flattenHex(accent, surfaceBg)
  const minTextContrast = Math.min(4.5, contrastRatio(flatBg, text) * 0.85)
  const bgLum = relativeLuminance(flatBg)
  const targetAccent =
    bgLum > 0.5 && relativeLuminance(flatAccent) > 0.5
      ? mixHex(flatAccent, "#000000", 0.35)
      : flatAccent

  for (const ratio of [0.42, 0.36, 0.3, 0.24, 0.18]) {
    const candidate = mixHex(flatBg, targetAccent, ratio)
    if (contrastRatio(candidate, text) >= minTextContrast) {
      return candidate
    }
  }
  return mixHex(flatBg, targetAccent, 0.18)
}

export interface Surfaces {
  background: string
  backgroundPanel: string
  backgroundElement: string
  backgroundActive: string
}

/** The layout has no borders, so a surface that repeats another one is nudged toward the text color. */
export function separateSurfaces(surfaces: Surfaces, text: string): Surfaces {
  const used: string[] = []
  const distinct = (color: string): string => {
    let next = color
    for (let ratio = 0.05; used.includes(next.toLowerCase()) && ratio < 0.5; ratio += 0.05) {
      next = mixHex(color, text, ratio)
    }
    used.push(next.toLowerCase())
    return next
  }
  return {
    background: distinct(surfaces.background),
    backgroundPanel: distinct(surfaces.backgroundPanel),
    backgroundElement: distinct(surfaces.backgroundElement),
    backgroundActive: distinct(surfaces.backgroundActive),
  }
}
