import { isTransparent, normalizeHex, toOklab } from "./color.ts";
import type { Point, Rect } from "./scope.ts";

export type OutlineMode = "outer" | "inner" | "sel-out";

const NEIGHBORS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

function cell(rows: readonly (readonly string[])[], x: number, y: number): string | null {
  const row = rows[y];
  if (!row || x < 0 || x >= row.length) return null;
  return row[x] ?? null;
}

export function darkerPaletteColor(source: string, palette: readonly string[]): string {
  const sourceL = toOklab(source).L;
  let next: { hex: string; L: number } | null = null;
  let darkest: { hex: string; L: number } | null = null;
  for (const color of palette) {
    if (isTransparent(color)) continue;
    const hex = normalizeHex(color);
    const L = toOklab(hex).L;
    if (!darkest || L < darkest.L) darkest = { hex, L };
    if (L < sourceL - 0.001 && (!next || L > next.L)) next = { hex, L };
  }
  if (next) return next.hex;
  if (darkest) return darkest.hex;
  throw new Error("Palette has no opaque color to darken toward");
}

export function outlinePixels(
  rows: readonly (readonly string[])[],
  opts: { mode: OutlineMode; color?: string; palette?: readonly string[]; originX?: number; originY?: number },
): { x: number; y: number; color: string }[] {
  const originX = opts.originX ?? 0;
  const originY = opts.originY ?? 0;
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const pixels: { x: number; y: number; color: string }[] = [];
  const paint = (x: number, y: number, source: string) => {
    const color = opts.color
      ? normalizeHex(opts.color)
      : darkerPaletteColor(source, opts.palette ?? []);
    pixels.push({ x: x + originX, y: y + originY, color });
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const here = cell(rows, x, y);
      if (!here) continue;
      const hereOpaque = !isTransparent(here);
      if (opts.mode === "inner") {
        if (!hereOpaque) continue;
        const open = NEIGHBORS.some(([dx, dy]) => {
          const neighbor = cell(rows, x + dx, y + dy);
          return neighbor === null || isTransparent(neighbor);
        });
        if (open) paint(x, y, here);
        continue;
      }
      if (hereOpaque) continue;
      let source: string | null = null;
      for (const [dx, dy] of NEIGHBORS) {
        if (opts.mode === "sel-out" && !(dx === 0 && dy === -1) && !(dx === -1 && dy === 0)) continue;
        const neighbor = cell(rows, x + dx, y + dy);
        if (neighbor && !isTransparent(neighbor)) {
          source = neighbor;
          break;
        }
      }
      if (source) paint(x, y, source);
    }
  }
  return pixels;
}

const BAYER_2 = [0, 2, 3, 1];
const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export function ditherPixels(
  width: number,
  height: number,
  opts: { pattern: "2x2" | "4x4"; colorA: string; colorB: string; mix?: number; originX?: number; originY?: number; mask?: readonly Point[] },
): { x: number; y: number; color: string }[] {
  const mix = opts.mix ?? 0.5;
  if (mix < 0 || mix > 1) throw new Error("mix must be from 0 to 1");
  const matrix = opts.pattern === "2x2" ? BAYER_2 : BAYER_4;
  const size = opts.pattern === "2x2" ? 2 : 4;
  const threshold = mix * (size * size);
  const colorA = normalizeHex(opts.colorA);
  const colorB = normalizeHex(opts.colorB);
  const originX = opts.originX ?? 0;
  const originY = opts.originY ?? 0;
  const mask = opts.mask ? new Set(opts.mask.map((point) => `${point.x - originX},${point.y - originY}`)) : null;
  const pixels: { x: number; y: number; color: string }[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask && !mask.has(`${x},${y}`)) continue;
      const index = (y % size) * size + (x % size);
      const color = (matrix[index] ?? 0) < threshold ? colorA : colorB;
      pixels.push({ x: x + originX, y: y + originY, color });
    }
  }
  return pixels;
}

export function regionOf(rect: Rect | undefined, width: number, height: number): Rect {
  return rect ?? { x: 0, y: 0, width, height };
}
