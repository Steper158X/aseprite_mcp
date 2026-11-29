import { nearestPaletteColor, normalizeHex, PALETTE_MATCH_DISTANCE, snapHex } from "./color.ts";

export type PaletteLockMode = "off" | "reject" | "snap";

let mode: PaletteLockMode = "off";

export function getPaletteLock(): PaletteLockMode {
  return mode;
}

export function setPaletteLock(next: PaletteLockMode): PaletteLockMode {
  mode = next;
  return mode;
}

export function lockColors(
  colors: readonly string[],
  palette: readonly string[],
  lock: PaletteLockMode,
): string[] {
  if (lock === "off") return colors.map((color) => normalizeHex(color));
  if (lock === "snap") return colors.map((color) => snapHex(color, palette));
  return colors.map((color) => {
    const hex = normalizeHex(color);
    if (hex.slice(7) === "00") return "#00000000";
    const nearest = nearestPaletteColor(hex, palette);
    if (!nearest) {
      throw new Error("Palette lock is on, but the sprite palette has no opaque colors");
    }
    if (nearest.distance > PALETTE_MATCH_DISTANCE) {
      throw new Error(`Color ${hex} is outside the locked palette (nearest ${nearest.hex})`);
    }
    return hex;
  });
}
