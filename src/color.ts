export type Oklab = { L: number; a: number; b: number };
export type Oklch = { L: number; C: number; H: number };

/** Colors closer than this in OKLab count as the same palette entry. */
export const PALETTE_MATCH_DISTANCE = 0.02;

export type Rgb = { r: number; g: number; b: number; a: number };

export function normalizeHex(input: string): string {
  const match = /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.exec(input.trim());
  if (!match || match[1] === undefined) {
    throw new Error(`Invalid hex color "${input}"`);
  }
  const hex = match[1].toLowerCase();
  return hex.length === 6 ? `#${hex}ff` : `#${hex}`;
}

export function parseHex(input: string): Rgb {
  const hex = normalizeHex(input);
  return {
    r: Number.parseInt(hex.slice(1, 3), 16),
    g: Number.parseInt(hex.slice(3, 5), 16),
    b: Number.parseInt(hex.slice(5, 7), 16),
    a: Number.parseInt(hex.slice(7, 9), 16),
  };
}

export function hexAlpha(input: string): number {
  return parseHex(input).a;
}

export function isTransparent(input: string): boolean {
  return hexAlpha(input) === 0;
}

function srgbToLinear(channel: number): number {
  const v = channel / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(channel: number): number {
  const v = Math.min(1, Math.max(0, channel));
  const encoded = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, encoded)) * 255);
}

function linearToOklab(r: number, g: number, b: number): Oklab {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

function oklabToLinear(lab: Oklab): { r: number; g: number; b: number } {
  const l = (lab.L + 0.3963377774 * lab.a + 0.2158037573 * lab.b) ** 3;
  const m = (lab.L - 0.1055613458 * lab.a - 0.0638541728 * lab.b) ** 3;
  const s = (lab.L - 0.0894841775 * lab.a - 1.291485548 * lab.b) ** 3;
  return {
    r: 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    g: -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    b: -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  };
}

export function toOklab(input: string): Oklab {
  const { r, g, b } = parseHex(input);
  return linearToOklab(srgbToLinear(r), srgbToLinear(g), srgbToLinear(b));
}

export function toOklch(input: string): Oklch {
  const lab = toOklab(input);
  const C = Math.hypot(lab.a, lab.b);
  let H = (Math.atan2(lab.b, lab.a) * 180) / Math.PI;
  if (H < 0) H += 360;
  return { L: lab.L, C, H };
}

export function deltaE(a: Oklab, b: Oklab): number {
  return Math.hypot(a.L - b.L, a.a - b.a, a.b - b.b);
}

function inGamut(r: number, g: number, b: number): boolean {
  const eps = 1e-4;
  return r >= -eps && r <= 1 + eps && g >= -eps && g <= 1 + eps && b >= -eps && b <= 1 + eps;
}

function oklchToLinear(L: number, C: number, H: number): { r: number; g: number; b: number } {
  const rad = (H * Math.PI) / 180;
  return oklabToLinear({ L, a: C * Math.cos(rad), b: C * Math.sin(rad) });
}

export function oklchToHex(L: number, C: number, H: number, alpha = 255): string {
  let lo = 0;
  let hi = Math.max(0, C);
  let best = oklchToLinear(L, 0, H);
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    const rgb = oklchToLinear(L, mid, H);
    if (inGamut(rgb.r, rgb.g, rgb.b)) {
      best = rgb;
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const a = Math.min(255, Math.max(0, Math.round(alpha)));
  const r = linearToSrgb(best.r).toString(16).padStart(2, "0");
  const g = linearToSrgb(best.g).toString(16).padStart(2, "0");
  const b = linearToSrgb(best.b).toString(16).padStart(2, "0");
  return `#${r}${g}${b}${a.toString(16).padStart(2, "0")}`;
}

/** Shortest signed hue delta, in degrees, in (-180, 180]. */
export function hueDelta(from: number, to: number): number {
  return ((to - from + 540) % 360) - 180;
}

export function hueToward(from: number, target: number, amount: number): number {
  return (from + hueDelta(from, target) * amount + 360) % 360;
}

const SHADOW_HUE = 280;
const HIGHLIGHT_HUE = 95;

/**
 * N colors from a shadow through `base` toward a highlight.
 * Shadows lean blue-purple with a small chroma change. Highlights lean yellow
 * and lose more chroma. Lightness rises from the first step to the last.
 */
export function paletteRamp(base: string, steps: number): string[] {
  if (!Number.isInteger(steps) || steps < 2 || steps > 16) {
    throw new Error("palette ramp steps must be an integer from 2 to 16");
  }
  const parsed = parseHex(base);
  const { L, C, H } = toOklch(base);
  let shadowL = Math.min(L * 0.5, L - 0.1);
  shadowL = Math.max(0.05, shadowL);
  let highlightL = Math.max(L + (1 - L) * 0.65, L + 0.1);
  highlightL = Math.min(0.97, highlightL);
  if (highlightL < shadowL + 0.28) {
    shadowL = Math.max(0.05, Math.min(shadowL, 0.18));
    highlightL = Math.min(0.97, shadowL + 0.5);
  }
  const shadowH = hueToward(H, SHADOW_HUE, 0.28);
  const highlightH = hueToward(H, HIGHLIGHT_HUE, 0.35);
  const colors: string[] = [];
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const Lt = shadowL + (highlightL - shadowL) * t;
    const Ct = C * (0.92 + (0.55 - 0.92) * t);
    const Ht = hueToward(shadowH, highlightH, t);
    colors.push(oklchToHex(Lt, Ct, Ht, parsed.a));
  }
  return colors;
}

export function nearestPaletteColor(
  input: string,
  palette: readonly string[],
): { hex: string; distance: number } | null {
  const source = toOklab(input);
  let bestHex: string | null = null;
  let best = Infinity;
  for (const entry of palette) {
    let normalized: string;
    try {
      normalized = normalizeHex(entry);
    } catch {
      continue;
    }
    if (hexAlpha(normalized) === 0) continue;
    const distance = deltaE(source, toOklab(normalized));
    if (distance < best) {
      best = distance;
      bestHex = normalized;
    }
  }
  if (bestHex === null) return null;
  return { hex: bestHex, distance: best };
}

export function snapHex(input: string, palette: readonly string[]): string {
  const hex = normalizeHex(input);
  if (isTransparent(hex)) return "#00000000";
  const nearest = nearestPaletteColor(hex, palette);
  if (!nearest) {
    throw new Error("Palette has no opaque colors to snap to");
  }
  return nearest.hex;
}
