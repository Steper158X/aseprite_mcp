import type { Point } from "./scope.ts";

export type BitmapFontName = "3x5" | "5x7";
export type TextAlign = "left" | "center" | "right";

/** House 3x5 glyphs, one 15-bit row-major string of # and . */
const GLYPH_3: Record<string, string> = {
  " ": "...............",
  "!": ".#..#..#..#....",
  '"': "#.#.#.#........",
  "#": "#.#.###.#.###.#",
  $: ".#.###.#.#.###.",
  "%": "#.#..#..#..#.#.",
  "&": ".#.#.#.#.#.#.##",
  "'": ".#..#..........",
  "(": ".#.#.#.#.#.#..#",
  ")": "#...#.#.#.#.#.#",
  "*": ".#.###.#.#.#...",
  "+": "..#..###..#....",
  ",": ".........#..#..",
  "-": ".....###.......",
  ".": "...........#...",
  "/": "...#..#..#..#..",
  "0": ".#.#.##.##.#.#.",
  "1": ".#.##..#..#..#.",
  "2": ".#.#..#..#.#.##",
  "3": "##..#..##..#.##",
  "4": "#..#.#.###..#..",
  "5": "###.#..##..#.##",
  "6": ".#.#..###.#.#.#",
  "7": "###..#..#..#..#",
  "8": ".#.#.#.#.#.#.#.",
  "9": ".#.#.#.###..#.#",
  ":": "..#.....#......",
  ";": "..#.....#..#...",
  "<": "..#.#.#.#..#...",
  "=": "...###...###...",
  ">": "#...#.#.#.#....",
  "?": ".#.#..#..#.....",
  "@": ".#.#.#.###.#..#",
  A: ".#.#.#####.##.#",
  B: "##.#.#.##.#.#.#",
  C: ".#.#.#.#..#.#..",
  D: "##.#.#.#.#.#.##",
  E: "####..##.#..###",
  F: "###.#..##.#..#.",
  G: ".#.#..#.##.#.##",
  H: "#.#.#.###.#.#.#",
  I: "###..#..#..#.##",
  J: "..#..#..#.#.#.#",
  K: "#.#.#.##.#.#.#.",
  L: "#..#..#..#..###",
  M: "#.###.#.#.#.#.#",
  N: "#.###.#.#.#.#.#",
  O: ".#.#.#.#.#.#..#",
  P: "##.#.#.##.#..#.",
  Q: ".#.#.#.#.#.##.#",
  R: "##.#.#.##.#.#.#",
  S: ".#.#..#..#.#.##",
  T: "###..#..#..#..#",
  U: "#.#.#.#.#.#..#.",
  V: "#.#.#.#.#.#..#.",
  W: "#.#.#.#.#.###.#",
  X: "#.#.#..#.#.#.#.",
  Y: "#.#.#..#..#..#.",
  Z: "###..#..#..#.##",
  "[": "##.#..#..#..##.",
  "\\": "#...#..#...#...",
  "]": ".##..#..#..#.##",
  "^": ".#.#.#.........",
  _: ".............##",
  "`": "#..#...........",
  a: ".....#.##.#.##.",
  b: "#..#.##.#.#.##.",
  c: ".....#.#..#..#.",
  d: "..#..##.#.#.##.",
  e: ".....#.###.#..#",
  f: ".#.#..##.#..#..",
  g: ".....##.#.##..#",
  h: "#..#.##.#.#.#.#",
  i: ".#....#..#..#..",
  j: "..#....#..#.#.#",
  k: "#..#.#.##.#.#.#",
  l: ".#..#..#..#..#.",
  m: "....###.#.#.#.#",
  n: ".....##.#.#.#.#",
  o: ".....#.#.#.#..#",
  p: ".....##.#.##.#.",
  q: ".....##.#.##..#",
  r: ".....##.#..#...",
  s: ".....#..#..#.##",
  t: "..#.###..#..#..",
  u: ".....#.#.#.#.##",
  v: ".....#.#.#.#..#",
  w: ".....#.#.#.###.",
  x: ".....#.#..#.#.#",
  y: ".....#.#.##..##",
  z: ".....###..#..##",
  "{": ".##.#..##..#..#",
  "|": ".#..#..#..#..#.",
  "}": "##...#..##.#.##",
  "~": "..#.#.#.#.#....",
};

const WIDTH_3 = 3;
const HEIGHT_3 = 5;

function rowsOf(pattern: string, width: number, height: number): string[] {
  if (pattern.length !== width * height) throw new Error(`Glyph pattern has ${pattern.length} cells`);
  const rows: string[] = [];
  for (let y = 0; y < height; y++) rows.push(pattern.slice(y * width, y * width + width));
  return rows;
}

function expandTo5x7(pattern: string): string[] {
  const source = rowsOf(pattern, WIDTH_3, HEIGHT_3);
  const rows: string[] = [];
  rows.push(".....");
  for (const row of source) {
    const cells = row.split("");
    const middle = cells[1] ?? ".";
    rows.push(`${cells[0] ?? "."}${middle}${middle}${cells[2] ?? "."}.`);
  }
  rows.push(".....");
  return rows;
}

export function glyphRows(char: string, font: BitmapFontName): string[] {
  const pattern = GLYPH_3[char];
  if (!pattern) throw new Error(`No bitmap glyph for ${JSON.stringify(char)}`);
  if (font === "3x5") return rowsOf(pattern, WIDTH_3, HEIGHT_3);
  return expandTo5x7(pattern);
}

export function fontSize(font: BitmapFontName): { width: number; height: number } {
  return font === "3x5" ? { width: 3, height: 5 } : { width: 5, height: 7 };
}

export function layoutBitmapText(input: {
  text: string;
  font: BitmapFontName;
  color: string;
  x: number;
  y: number;
  align?: TextAlign;
  width?: number;
}): { x: number; y: number; color: string }[] {
  const { width: glyphWidth, height: glyphHeight } = fontSize(input.font);
  const gap = 1;
  const align = input.align ?? "left";
  const lines = input.text.split("\n");
  const pixels: { x: number; y: number; color: string }[] = [];
  lines.forEach((line, lineIndex) => {
    const chars = [...line];
    const lineWidth = chars.length === 0 ? 0 : chars.length * glyphWidth + (chars.length - 1) * gap;
    const box = input.width ?? lineWidth;
    let start = input.x;
    if (align === "center") start = input.x + Math.floor((box - lineWidth) / 2);
    if (align === "right") start = input.x + box - lineWidth;
    chars.forEach((char, index) => {
      const rows = glyphRows(char, input.font);
      const originX = start + index * (glyphWidth + gap);
      const originY = input.y + lineIndex * (glyphHeight + gap);
      rows.forEach((row, y) => {
        [...row].forEach((cell, x) => {
          if (cell === "#") pixels.push({ x: originX + x, y: originY + y, color: input.color });
        });
      });
    });
  });
  return pixels;
}

export function supportedGlyphs(): string[] {
  return Object.keys(GLYPH_3);
}

export function coversPrintableAscii(): boolean {
  for (let code = 32; code <= 126; code++) {
    if (!GLYPH_3[String.fromCharCode(code)]) return false;
  }
  return true;
}

export type TextPixel = Point & { color: string };
