import { describe, expect, test } from "bun:test";
import { formatAscii, parseAscii } from "../src/ascii-art.ts";
import {
  hueDelta,
  normalizeHex,
  paletteRamp,
  snapHex,
  toOklch,
} from "../src/color.ts";
import { lockColors, setPaletteLock } from "../src/palette-lock.ts";
import { listPalettePresets, palettePreset } from "../src/palette-presets.ts";
import { analyzeColors, lintFrames, lintSprite, shadeHex } from "../src/pixel-lint.ts";
import { listRules, readRule, RULE_PROMPTS } from "../src/rules.ts";

const T = "#00000000";
const R = "#ff0000ff";

function hueDistance(from: number, to: number): number {
  return Math.abs(hueDelta(from, to));
}

describe("rules", () => {
  test("every served rule file loads, and sources.md stays off the resource list", () => {
    expect(listRules()).toEqual([
      "animation",
      "core",
      "critique",
      "effects",
      "hi-detail",
      "landscape",
      "workflow",
    ]);
    const markers: Record<string, string> = {
      animation: "# Animation Rules",
      core: "# Core Pixel-Art Rules",
      critique: "# Critique Checklist",
      effects: "# Animated Effects and Particles",
      "hi-detail": "# High-Detail Pixel Art",
      landscape: "# Landscape and Scene Rules",
      workflow: "# Workflow: Brief to Done",
    };
    for (const name of listRules()) {
      const text = readRule(name);
      const marker = markers[name];
      if (!marker) throw new Error(`missing marker for ${name}`);
      expect(text.length).toBeGreaterThan(400);
      expect(text).toContain(marker);
      expect(text).not.toContain("placeholder");
    }
    for (const name of ["effects", "hi-detail", "landscape"]) {
      expect(readRule(name)).toContain("**(est.)**");
    }
    for (const tool of [
      "get_ascii",
      "get_screenshot",
      "validate_sprite",
      "preview_tiled",
      "generate_particles",
      "scene_layers",
      "tileable",
      "256x256",
      "1024",
      "rules://landscape",
      "rules://hi-detail",
      "rules://effects",
    ]) {
      expect(readRule("workflow")).toContain(tool);
    }
    expect(readRule("landscape")).toContain("preview_tiled");
    expect(readRule("hi-detail")).toContain("256x256");
    expect(readRule("effects")).toContain("generate_particles");
    expect(readRule("workflow")).not.toContain("Planned");
    expect(readRule("critique")).toContain("RUBRIC:");
    expect(readRule("sources")).toContain("Sources Consulted");
    expect(listRules()).not.toContain("sources");
    expect(RULE_PROMPTS.map((prompt) => prompt.rule).sort()).toEqual([
      "animation",
      "core",
      "critique",
      "effects",
      "hi-detail",
      "landscape",
      "workflow",
    ]);
    expect(RULE_PROMPTS.map((prompt) => prompt.name)).toEqual([
      "pixel-art-core",
      "pixel-art-workflow",
      "pixel-art-animation",
      "pixel-art-critique",
      "pixel-art-landscape",
      "pixel-art-hi-detail",
      "pixel-art-effects",
    ]);
    expect(() => readRule("../secret")).toThrow(/Unknown rule/);
  });
});

describe("paletteRamp", () => {
  test("walks from a cooler shadow to a warmer highlight with rising lightness", () => {
    const colors = paletteRamp("#d24a3a", 5);
    const steps = colors.map((color) => toOklch(color));
    const first = steps[0]!;
    const last = steps[steps.length - 1]!;

    expect(first.L).toBeLessThan(last.L);
    for (let i = 1; i < steps.length; i++) {
      expect(steps[i]!.L).toBeGreaterThan(steps[i - 1]!.L);
    }
    expect(hueDistance(first.H, 280)).toBeLessThan(hueDistance(last.H, 280));
    expect(hueDistance(last.H, 95)).toBeLessThan(hueDistance(first.H, 95));

    const baseC = toOklch("#d24a3a").C;
    expect(Math.abs(first.C - baseC)).toBeLessThan(Math.abs(last.C - baseC));
  });

  test("rejects a step count outside 2..16", () => {
    expect(() => paletteRamp("#ff0000", 1)).toThrow(/2 to 16/);
  });
});

describe("snapHex", () => {
  const palette = ["#000000", "#ffffff", "#ff0000"];

  test("maps a near red to red and a near black to black", () => {
    expect(snapHex("#fe0101", palette)).toBe("#ff0000ff");
    expect(snapHex("#010101", palette)).toBe("#000000ff");
    expect(snapHex("#eeeeee", palette)).toBe("#ffffffff");
  });

  test("keeps an exact palette color and leaves transparent alone", () => {
    expect(snapHex("#ff0000", palette)).toBe("#ff0000ff");
    expect(snapHex("#00000000", palette)).toBe("#00000000");
  });
});

describe("ascii grid", () => {
  test("parses the documented legend and paints transparent cells", () => {
    const text = ["origin 2 3", ". - transparent", "0 0 #ff0000ff", "---", ".0", "00"].join("\n");
    const grid = parseAscii(text);
    expect(grid.width).toBe(2);
    expect(grid.height).toBe(2);
    expect(grid.pixels).toEqual([
      { x: 2, y: 3, color: "#00000000" },
      { x: 3, y: 3, color: "#ff0000ff" },
      { x: 2, y: 4, color: "#ff0000ff" },
      { x: 3, y: 4, color: "#ff0000ff" },
    ]);
  });

  test("round-trips pixels, including an off-palette color", () => {
    const rows = [
      [T, "#ff0000ff", "#123456ff"],
      ["#ff0000ff", "#00ff00ff", T],
    ];
    const text = formatAscii({ x: 4, y: 1, rows, palette: ["#ff0000", "#00ff00", "#0000ff"] });
    const grid = parseAscii(text);
    expect(grid.pixels.map((pixel) => pixel.color)).toEqual([
      T,
      "#ff0000ff",
      "#123456ff",
      "#ff0000ff",
      "#00ff00ff",
      T,
    ]);
    const off = grid.legend.find((entry) => entry.color === "#123456ff");
    expect(off?.index).toBeNull();
  });

  test("editing one glyph changes only that pixel, and '.' erases it", () => {
    const text = formatAscii({
      x: 0,
      y: 0,
      rows: [
        ["#ff0000ff", "#00ff00ff"],
        ["#00ff00ff", "#ff0000ff"],
      ],
      palette: ["#ff0000", "#00ff00"],
    });
    const before = parseAscii(text);
    const parts = text.split("---\n");
    const rows = parts[1]!.split("\n");
    rows[0] = `.${rows[0]!.slice(1)}`;
    const after = parseAscii(`${parts[0]}---\n${rows.join("\n")}`);
    const changed = after.pixels.filter((pixel, index) => pixel.color !== before.pixels[index]?.color);
    expect(changed).toEqual([{ x: 0, y: 0, color: "#00000000" }]);
  });

  test("rejects rows of unequal width", () => {
    const text = ["origin 0 0", "0 0 #ff0000ff", "---", "00", "0"].join("\n");
    expect(() => parseAscii(text)).toThrow(/width/);
  });
});

describe("palette presets and lock", () => {
  test("includes the public palettes and three original ramps", () => {
    const names = listPalettePresets().map((preset) => preset.name);
    expect(names).toEqual(["pico-8", "game-boy", "cga", "dusk-5", "moss-5", "ink-4"]);

    const pico = palettePreset("pico-8");
    expect(pico).toHaveLength(16);
    expect(pico).toContain("#1d2b53");
    expect(pico).toContain("#ff004d");

    const boy = palettePreset("game-boy").map((color) => toOklch(color).L);
    expect(boy).toHaveLength(4);
    for (let i = 1; i < boy.length; i++) expect(boy[i]!).toBeGreaterThan(boy[i - 1]!);

    const cga = palettePreset("cga");
    expect(cga).toHaveLength(16);
    expect(cga).toContain("#aa5500");
    expect(cga).toContain("#ffffff");

    for (const name of ["dusk-5", "moss-5"] as const) {
      const lightness = palettePreset(name).map((color) => toOklch(color).L);
      expect(lightness.length).toBeGreaterThanOrEqual(5);
      for (let i = 1; i < lightness.length; i++) {
        expect(lightness[i]!).toBeGreaterThan(lightness[i - 1]!);
      }
    }
    expect(palettePreset("ink-4")).toHaveLength(4);
  });

  test("reject blocks an off-palette color and snap maps it, including transparent", () => {
    expect(() => lockColors(["#ffffff"], ["#112233"], "reject")).toThrow(/outside the locked palette/);
    expect(lockColors(["#ffffff"], ["#112233"], "snap")).toEqual(["#112233ff"]);
    expect(lockColors(["#ffffff"], ["#112233"], "off")).toEqual(["#ffffffff"]);
    expect(lockColors(["#00000000"], ["#112233"], "snap")).toEqual(["#00000000"]);
    setPaletteLock("snap");
    expect(setPaletteLock("off")).toBe("off");
  });
});

describe("analyzeColors", () => {
  test("reports a near-duplicate pair and one lightness ramp", () => {
    const palette = ["#4a1a18", "#8f332c", "#d25a48", "#f3b2a4"];
    const analysis = analyzeColors([...palette, "#ff0000", "#fe0000"]);
    expect(analysis.nearDuplicates.some((pair) => pair.deltaE <= 0.02)).toBe(true);
    const ramp = analyzeColors(palette).ramps[0];
    expect(ramp?.colors).toEqual(palette.map((color) => normalizeHex(color)));
  });
});

describe("shadeHex", () => {
  const palette = ["#4a1a18", "#8f332c", "#d25a48", "#f3b2a4"];

  test("steps to the neighboring ramp color, snapping first when the pixel is slightly off", () => {
    expect(shadeHex("#d25a48", palette, "darker", 1)).toBe(normalizeHex("#8f332c"));
    expect(shadeHex("#d25a48", palette, "lighter", 1)).toBe(normalizeHex("#f3b2a4"));
    expect(shadeHex("#d25a49", palette, "darker", 1)).toBe(normalizeHex("#8f332c"));
    expect(shadeHex("#00000000", palette, "lighter", 1)).toBe("#00000000");
  });
});

describe("lintSprite", () => {
  test("points at an orphan, an off-palette pixel, and a semi-transparent pixel", () => {
    const orphan = lintSprite({
      rows: [
        [T, T, T],
        [T, R, T],
        [T, T, T],
      ],
      palette: ["#ff0000"],
      originX: 10,
      originY: 20,
    }).find((issue) => issue.type === "orphan");
    expect(orphan).toMatchObject({ severity: "warn", x: 11, y: 21 });

    const off = lintSprite({
      rows: [["#00ff00ff"]],
      palette: ["#112233"],
    }).find((issue) => issue.type === "off-palette");
    expect(off).toMatchObject({ x: 0, y: 0 });

    const semi = lintSprite({
      rows: [["#ff000080"]],
      palette: ["#ff0000"],
    }).find((issue) => issue.type === "semi-transparent");
    expect(semi).toMatchObject({ x: 0, y: 0 });
  });

  test("points at a doubled outline and a 1px outline gap", () => {
    const doubled = lintSprite({
      rows: [
        [T, T, T, T, T, T],
        [T, R, R, R, R, T],
        [T, R, R, R, R, T],
        [T, T, T, T, T, T],
      ],
      palette: ["#ff0000"],
    }).find((issue) => issue.type === "doubled-outline");
    expect(doubled?.pixels).toContainEqual({ x: 1, y: 1 });

    const broken = lintSprite({
      rows: [
        [R, R, R, R, R],
        [R, T, T, T, R],
        [R, R, T, R, R],
        [R, T, T, T, R],
        [R, R, R, R, R],
      ],
      palette: ["#ff0000"],
    }).find((issue) => issue.type === "broken-outline");
    expect(broken?.pixels).toContainEqual({ x: 2, y: 2 });
  });

  test("points at equal color bands, a long stair, and too many colors", () => {
    const A = "#aa2222ff";
    const B = "#ee8822ff";
    const band = lintSprite({
      rows: [
        [A, A, A, A, B, B, B, B],
        [A, A, A, A, B, B, B, B],
        [A, A, A, A, B, B, B, B],
      ],
      palette: [A, B],
    }).find((issue) => issue.type === "banding");
    expect(band).toMatchObject({ x: 0, y: 0 });

    const F = "#222222ff";
    const line = (filled: number[]) =>
      Array.from({ length: 10 }, (_, index) => (filled.includes(index) ? F : T));
    const jaggy = lintSprite({
      rows: [line([0]), line([1]), line([2]), line([3, 4, 5, 6])],
      palette: [F],
    }).find((issue) => issue.type === "jaggy");
    expect(jaggy).toMatchObject({ x: 3, y: 3 });

    const busy = lintSprite({
      rows: Array.from({ length: 8 }, (_, y) =>
        Array.from({ length: 8 }, (_, x) => {
          const n = (y * 8 + x) % 16;
          return `#${(n * 15).toString(16).padStart(2, "0")}4080ff`;
        }),
      ),
    }).find((issue) => issue.type === "too-many-colors");
    expect(busy?.hint).toContain("budget 4");
  });

  test("flags untagged frames and uniform timing", () => {
    const frames = [
      { frameNumber: 1, durationMs: 100 },
      { frameNumber: 2, durationMs: 100 },
      { frameNumber: 3, durationMs: 100 },
    ];
    const open = lintFrames(frames, []).map((issue) => issue.type);
    expect(open).toContain("untagged-frames");
    expect(open).toContain("uniform-timing");

    const tagged = lintFrames(frames, [{ fromFrame: 1, toFrame: 3 }]).map((issue) => issue.type);
    expect(tagged).not.toContain("untagged-frames");
    expect(tagged).toContain("uniform-timing");

    const pair = lintFrames(
      [
        { frameNumber: 1, durationMs: 100 },
        { frameNumber: 2, durationMs: 100 },
      ],
      [],
    ).map((issue) => issue.type);
    expect(pair).toContain("untagged-frames");
    expect(pair).not.toContain("uniform-timing");
  });

  test("flags a tile seam on the edge that does not wrap", () => {
    const seam = lintSprite({
      rows: [
        [R, T, T, T],
        [R, T, T, T],
        [T, T, T, R],
        [T, T, T, R],
      ],
      tileable: true,
    });
    const horizontal = seam.find((issue) => issue.type === "tile-seam-x");
    const vertical = seam.find((issue) => issue.type === "tile-seam-y");
    expect(horizontal?.pixels).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: 2 },
      { x: 0, y: 3 },
    ]);
    expect(vertical?.pixels).toEqual([
      { x: 0, y: 0 },
      { x: 3, y: 0 },
    ]);

    const wrapped = lintSprite({
      rows: [
        [R, T, T, R],
        [R, T, T, R],
        [R, T, T, R],
        [R, T, T, R],
      ],
      originX: 4,
      originY: 5,
      tileable: true,
    });
    expect(wrapped.some((issue) => issue.type === "tile-seam-x" || issue.type === "tile-seam-y")).toBe(false);
  });

  test("scene mode allows more colors and softens foliage notes", () => {
    const rows = Array.from({ length: 32 }, (_, y) =>
      Array.from({ length: 32 }, (_, x) => {
        const n = (y * 32 + x) % 20;
        return `#${(n * 12).toString(16).padStart(2, "0")}4060ff`;
      }),
    );
    const sprite = lintSprite({ rows }).find((issue) => issue.type === "too-many-colors");
    const scene = lintSprite({ rows, scene: true }).find((issue) => issue.type === "too-many-colors");
    expect(sprite?.hint).toContain("budget 16");
    expect(scene).toBeUndefined();

    const speck = lintSprite({
      rows: [
        [T, T, T],
        [T, R, T],
        [T, T, T],
      ],
      scene: true,
    }).find((issue) => issue.type === "orphan");
    expect(speck?.severity).toBe("info");

    const A = "#aa2222ff";
    const B = "#ee8822ff";
    const band = lintSprite({
      rows: [
        [A, A, A, A, B, B, B, B],
        [A, A, A, A, B, B, B, B],
        [A, A, A, A, B, B, B, B],
      ],
      palette: [A, B],
      scene: true,
    }).find((issue) => issue.type === "banding");
    expect(band?.severity).toBe("info");
  });

  test("lints a 320x180 canvas quickly when colors already match the palette", () => {
    const row = new Array<string>(320).fill("#112233ff");
    const rows = new Array<string[]>(180).fill(row);
    const start = performance.now();
    const issues = lintSprite({
      rows,
      palette: ["#112233"],
      scene: true,
      tileable: true,
    });
    expect(performance.now() - start).toBeLessThan(1500);
    expect(issues.some((issue) => issue.type === "tile-seam-x" || issue.type === "tile-seam-y")).toBe(false);
    expect(issues.some((issue) => issue.type === "off-palette")).toBe(false);
  });
});
