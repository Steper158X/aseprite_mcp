import { describe, expect, test } from "bun:test";
import { coversPrintableAscii, glyphRows, layoutBitmapText } from "../src/bitmap-font.ts";
import { spriteTemplate } from "../src/templates.ts";
import { tileCells, tileGuidePixels, tileSeams } from "../src/tiles.ts";

describe("templates, tiles, and bitmap text", () => {
  test("templates name a canvas, a palette, layers, and a brief", () => {
    const scene = spriteTemplate("scene-320x180");
    expect(scene.width).toBe(320);
    expect(scene.height).toBe(180);
    expect(scene.palette).toBe("moss-5");
    expect(scene.layers).toEqual(["bg-far", "bg-mid", "fg", "fx"]);
    expect(scene.brief.subject).toBe("landscape");
    expect(spriteTemplate("character-32").layers).toContain("guides");
    expect(spriteTemplate("tile-16").width).toBe(16);
    expect(() => spriteTemplate("nope")).toThrow(/Unknown sprite template/);
  });

  test("a tile grid lists every cell and draws the lines between them", () => {
    expect(tileCells(2, 2, 16)).toEqual([
      { column: 0, row: 0, x: 0, y: 0, width: 16, height: 16 },
      { column: 1, row: 0, x: 16, y: 0, width: 16, height: 16 },
      { column: 0, row: 1, x: 0, y: 16, width: 16, height: 16 },
      { column: 1, row: 1, x: 16, y: 16, width: 16, height: 16 },
    ]);
    const guides = tileGuidePixels(2, 1, 4);
    expect(guides.some((pixel) => pixel.x === 4 && pixel.y === 0)).toBe(true);
  });

  test("seam check flags only the tile whose edges disagree", () => {
    const rows = [
      ["#ffffffff", "#ffffffff", "#ffffffff", "#000000ff"],
      ["#ffffffff", "#ffffffff", "#ffffffff", "#000000ff"],
    ];
    const report = tileSeams(rows, 2);
    expect(report[0]?.issues).toEqual([]);
    expect(report[1]?.issues.some((issue) => issue.type === "tile-seam-x")).toBe(true);
  });

  test("bitmap text covers printable ASCII and honors alignment", () => {
    expect(coversPrintableAscii()).toBe(true);
    expect(glyphRows("A", "3x5")).toEqual([".#.", "#.#", "###", "#.#", "#.#"]);
    expect(glyphRows(" ", "3x5").join("")).not.toContain("#");
    expect(glyphRows("A", "5x7")).toHaveLength(7);
    expect(glyphRows("A", "5x7")[0]).toHaveLength(5);
    const left = layoutBitmapText({ text: "A", font: "3x5", color: "#ffffffff", x: 0, y: 0, align: "left", width: 9 });
    const right = layoutBitmapText({ text: "A", font: "3x5", color: "#ffffffff", x: 0, y: 0, align: "right", width: 9 });
    expect(Math.min(...left.map((pixel) => pixel.x))).toBe(0);
    expect(Math.min(...right.map((pixel) => pixel.x))).toBe(6);
  });
});
