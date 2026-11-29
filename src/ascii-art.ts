import { isTransparent, normalizeHex } from "./color.ts";
import type { Pixel } from "./protocol.ts";

/** Glyphs for palette indices 0..61. '.' is reserved for transparent. */
export const ASCII_GLYPHS = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

export const ASCII_FORMAT = [
  "ASCII pixel grid:",
  "origin <x> <y>",
  "<glyph> <palette index or -> <#RRGGBBAA or transparent>",
  "---",
  "one row of glyphs per line",
  "'.' is always transparent. Glyphs 0-9, a-z, A-Z map to colors in the legend.",
  "The hex in the legend is what gets painted; the index is the palette slot, or '-' when the color is not in the palette.",
].join(" ");

export type AsciiLegendEntry = {
  glyph: string;
  index: number | null;
  color: string | null;
};

export type AsciiGrid = {
  x: number;
  y: number;
  width: number;
  height: number;
  legend: AsciiLegendEntry[];
  rows: string[];
  pixels: Pixel[];
};

function glyphForSlot(slot: number): string {
  const glyph = ASCII_GLYPHS[slot];
  if (!glyph) {
    throw new Error(`ASCII grid supports at most ${ASCII_GLYPHS.length} opaque colors`);
  }
  return glyph;
}

export function formatAscii(input: {
  x: number;
  y: number;
  rows: readonly (readonly string[])[];
  palette?: readonly string[];
}): string {
  const firstRow = input.rows[0];
  if (!firstRow || firstRow.length === 0) {
    throw new Error("ASCII grid is empty");
  }
  const width = firstRow.length;
  const palette = (input.palette ?? []).map((color) => normalizeHex(color));
  const used = new Map<string, { glyph: string; index: number | null }>();
  let nextSlot = 0;

  const claim = (color: string): string => {
    const existing = used.get(color);
    if (existing) return existing.glyph;
    const index = palette.findIndex((entry) => entry === color);
    const glyph = glyphForSlot(nextSlot);
    nextSlot += 1;
    used.set(color, { glyph, index: index >= 0 ? index : null });
    return glyph;
  };

  const lines: string[] = [];
  for (const row of input.rows) {
    if (row.length !== width) {
      throw new Error("ASCII rows must be the same width");
    }
    let line = "";
    for (const cell of row) {
      const color = normalizeHex(cell);
      line += isTransparent(color) ? "." : claim(color);
    }
    lines.push(line);
  }

  const legend: string[] = [];
  if (lines.some((line) => line.includes("."))) {
    legend.push(". - transparent");
  }
  const ordered = [...used.entries()].sort(
    (a, b) => ASCII_GLYPHS.indexOf(a[1].glyph) - ASCII_GLYPHS.indexOf(b[1].glyph),
  );
  for (const [color, entry] of ordered) {
    legend.push(`${entry.glyph} ${entry.index === null ? "-" : entry.index} ${color}`);
  }

  return [`origin ${Math.trunc(input.x)} ${Math.trunc(input.y)}`, ...legend, "---", ...lines].join("\n");
}

const ORIGIN_LINE = /^origin\s+(-?\d+)\s+(-?\d+)\s*$/;
const LEGEND_LINE = /^(\S)\s+(\d+|-)\s+(transparent|#[0-9a-fA-F]{6}|#[0-9a-fA-F]{8})\s*$/;

export function parseAscii(text: string): AsciiGrid {
  const rawLines = text.split(/\r?\n/);
  const content = rawLines.map((line) => line.trimEnd()).filter((line, index, all) => {
    if (line.trim() !== "") return true;
    const separator = all.findIndex((item) => item.trim() === "---");
    return separator >= 0 && index > separator;
  });
  const body = content.map((line) => line.trim()).filter((line) => line !== "");
  const originSource = body[0];
  const originMatch = originSource ? ORIGIN_LINE.exec(originSource) : null;
  if (!originMatch || originMatch[1] === undefined || originMatch[2] === undefined) {
    throw new Error('ASCII grid must start with "origin <x> <y>"');
  }
  const x = Number.parseInt(originMatch[1], 10);
  const y = Number.parseInt(originMatch[2], 10);
  const separator = body.indexOf("---");
  if (separator < 1) {
    throw new Error('ASCII grid is missing the "---" line between the legend and the rows');
  }

  const legend = new Map<string, AsciiLegendEntry>();
  for (const line of body.slice(1, separator)) {
    const match = LEGEND_LINE.exec(line);
    if (!match || match[1] === undefined || match[2] === undefined || match[3] === undefined) {
      throw new Error(`Bad ASCII legend line: ${line}`);
    }
    const glyph = match[1];
    if (glyph !== "." && !ASCII_GLYPHS.includes(glyph)) {
      throw new Error(`ASCII glyph "${glyph}" is not '.' or a palette glyph`);
    }
    if (legend.has(glyph)) {
      throw new Error(`Duplicate ASCII glyph "${glyph}"`);
    }
    const transparent = glyph === "." || match[3] === "transparent";
    if (glyph === "." && match[3] !== "transparent" && normalizeHex(match[3]) !== "#00000000") {
      throw new Error("'.' is transparent and cannot map to an opaque color");
    }
    if (glyph !== "." && transparent) {
      throw new Error(`Glyph "${glyph}" cannot be transparent; use '.'`);
    }
    legend.set(glyph, {
      glyph,
      index: match[2] === "-" ? null : Number.parseInt(match[2], 10),
      color: transparent ? null : normalizeHex(match[3]),
    });
  }
  if (!legend.has(".")) {
    legend.set(".", { glyph: ".", index: null, color: null });
  }

  const rows = body.slice(separator + 1);
  if (rows.length === 0) {
    throw new Error("ASCII grid has no pixel rows");
  }
  const width = [...rows[0]!].length;
  if (width === 0) {
    throw new Error("ASCII grid has an empty row");
  }
  const pixels: Pixel[] = [];
  for (let rowIdx = 0; rowIdx < rows.length; rowIdx++) {
    const glyphs = [...rows[rowIdx]!];
    if (glyphs.length !== width) {
      throw new Error(`ASCII row ${rowIdx} has width ${glyphs.length}; expected ${width}`);
    }
    for (let colIdx = 0; colIdx < glyphs.length; colIdx++) {
      const glyph = glyphs[colIdx]!;
      const entry = legend.get(glyph);
      if (!entry) {
        throw new Error(`Unknown ASCII glyph "${glyph}" at row ${rowIdx}, column ${colIdx}`);
      }
      pixels.push({
        x: x + colIdx,
        y: y + rowIdx,
        color: entry.color ?? "#00000000",
      });
    }
  }

  return {
    x,
    y,
    width,
    height: rows.length,
    legend: [...legend.values()],
    rows,
    pixels,
  };
}
