import { describe, expect, test } from "bun:test";
import { ditherPixels, darkerPaletteColor, outlinePixels } from "../src/craft.ts";
import { clipPixels, intersectRects } from "../src/scope.ts";

const T = "#00000000";
const RED = "#ff0000ff";
const BLACK = "#111111ff";
const MID = "#555555ff";

describe("scope", () => {
  test("keeps pixels inside the rect and the mask", () => {
    const pixels = [
      { x: 0, y: 0, color: RED },
      { x: 2, y: 0, color: RED },
      { x: 1, y: 1, color: RED },
    ];
    expect(clipPixels(pixels, { rect: { x: 1, y: 0, width: 2, height: 1 } }).map((pixel) => pixel.x)).toEqual([2]);
    expect(clipPixels(pixels, { mask: [{ x: 1, y: 1 }] })).toEqual([{ x: 1, y: 1, color: RED }]);
    expect(intersectRects({ x: 0, y: 0, width: 4, height: 4 }, { x: 2, y: 2, width: 4, height: 1 })).toEqual({
      x: 2,
      y: 2,
      width: 2,
      height: 1,
    });
  });
});

describe("outline and dither", () => {
  test("outer, inner, and shadow-side outlines", () => {
    const rows = [
      [T, T, T],
      [T, RED, T],
      [T, T, T],
    ];
    expect(outlinePixels(rows, { mode: "outer", color: BLACK }).map((pixel) => [pixel.x, pixel.y])).toEqual([
      [1, 0],
      [0, 1],
      [2, 1],
      [1, 2],
    ]);
    expect(outlinePixels(rows, { mode: "inner", color: BLACK })).toEqual([{ x: 1, y: 1, color: BLACK }]);
    expect(outlinePixels(rows, { mode: "sel-out", color: BLACK }).map((pixel) => [pixel.x, pixel.y])).toEqual([
      [2, 1],
      [1, 2],
    ]);
  });

  test("ramp-darker steps to the next lower lightness", () => {
    expect(darkerPaletteColor("#ddddddff", ["#ffffffff", "#888888ff", "#111111ff"])).toBe("#888888ff");
    expect(darkerPaletteColor("#111111ff", [MID, BLACK])).toBe(BLACK);
  });

  test("a 2x2 dither at half mix paints two of each color", () => {
    const pixels = ditherPixels(2, 2, { pattern: "2x2", colorA: RED, colorB: BLACK, mix: 0.5 });
    const a = pixels.filter((pixel) => pixel.color === RED);
    expect(a).toHaveLength(2);
    expect(pixels.find((pixel) => pixel.x === 0 && pixel.y === 0)?.color).toBe(RED);
    expect(pixels.find((pixel) => pixel.x === 1 && pixel.y === 0)?.color).toBe(BLACK);
  });
});
