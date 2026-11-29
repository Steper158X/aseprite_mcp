import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { ASCII_FORMAT, formatAscii, parseAscii } from "../ascii-art.ts";
import { RULES_CORE_NOTE } from "../rules.ts";
import type { Router } from "../backend.ts";
import { paletteRamp } from "../color.ts";
import { analyzeColors, lintSprite, shadeGrid, snapGrid } from "../pixel-lint.ts";
import { getPaletteLock, setPaletteLock } from "../palette-lock.ts";
import { PALETTE_PRESET_NAMES, palettePreset } from "../palette-presets.ts";
import { asArray } from "../protocol.ts";
import { MAX_RASTER_PIXELS } from "../raster.ts";
import { hexColorSchema, jsonOk, layerFrameShape, runBackendTool, toolError } from "./common.ts";
import { clipDraw, resolveScope, scopePayload, scopeShape } from "./scope.ts";
import { guardColors } from "./palette-guard.ts";

const MAX_ASCII_CELLS = 128 * 128;
const MAX_REGION_PIXELS = 512 * 320;
const TILE = 256;

const rectShape = z
  .object({
    x: z.number().int().describe("Top-left 0-based X"),
    y: z.number().int().describe("Top-left 0-based Y"),
    width: z.number().int().min(1).describe("Width in pixels"),
    height: z.number().int().min(1).describe("Height in pixels"),
  })
  .optional()
  .describe("Rectangle to read. Omit to use the selection, or the whole sprite when the selection is empty.");

type Rect = { x: number; y: number; width: number; height: number };
type Area = Rect & { source: "rect" | "selection" | "sprite" };

function numberField(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
}

async function spriteInfo(router: Router): Promise<{ mode: "live" | "headless"; info: Record<string, unknown> }> {
  const { mode, result } = await router.call<Record<string, unknown>>("get_sprite_info", {});
  return { mode, info: result };
}

async function resolveArea(router: Router, rect: Rect | undefined): Promise<Area> {
  if (rect) return { ...rect, source: "rect" };
  const { result } = await router.call<Record<string, unknown>>("get_selection", {});
  const width = numberField(result.width);
  const height = numberField(result.height);
  if (result.isEmpty === false && width > 0 && height > 0) {
    return {
      x: numberField(result.x),
      y: numberField(result.y),
      width,
      height,
      source: "selection",
    };
  }
  const { info } = await spriteInfo(router);
  return {
    x: 0,
    y: 0,
    width: numberField(info.width),
    height: numberField(info.height),
    source: "sprite",
  };
}

export async function readRegion(
  router: Router,
  area: Rect,
  opts: { layer?: string; frame?: number },
): Promise<string[][]> {
  if (area.width * area.height > MAX_REGION_PIXELS) {
    throw new Error(
      `Region is ${area.width}x${area.height}. Pass a rect of at most ${MAX_REGION_PIXELS} pixels.`,
    );
  }
  const rows: string[][] = Array.from({ length: area.height }, () => new Array<string>(area.width).fill("#00000000"));
  for (let dy = 0; dy < area.height; dy += TILE) {
    for (let dx = 0; dx < area.width; dx += TILE) {
      const tw = Math.min(TILE, area.width - dx);
      const th = Math.min(TILE, area.height - dy);
      const { result } = await router.call<Record<string, unknown>>("get_pixels", {
        x: area.x + dx,
        y: area.y + dy,
        width: tw,
        height: th,
        ...(opts.layer !== undefined ? { layer: opts.layer } : {}),
        ...(opts.frame !== undefined ? { frame: opts.frame } : {}),
      });
      const tile = asArray<unknown>(result.rows).map((row) => asArray<string>(row));
      for (let row = 0; row < th; row++) {
        const dest = rows[dy + row];
        const src = tile[row] ?? [];
        if (!dest) continue;
        for (let col = 0; col < tw; col++) dest[dx + col] = src[col] ?? "#00000000";
      }
    }
  }
  return rows;
}

async function paletteOf(router: Router): Promise<string[]> {
  const { result } = await router.call<Record<string, unknown>>("get_palette", {});
  return asArray<string>(result.colors);
}

async function paintChanged(
  router: Router,
  pixels: { x: number; y: number; color: string }[],
  opts: { layer?: string; frame?: number; toolName: string },
): Promise<{ mode: "live" | "headless"; result: unknown } | null> {
  if (pixels.length === 0) return null;
  if (pixels.length > MAX_RASTER_PIXELS) {
    throw new Error(
      `This would change ${pixels.length} pixels (max ${MAX_RASTER_PIXELS}). Pass a smaller rect.`,
    );
  }
  const colors = await guardColors(router, pixels.map((pixel) => pixel.color));
  const locked = pixels.map((pixel, index) => ({ ...pixel, color: colors[index] ?? pixel.color }));
  const { mode, result } = await router.call(
    "draw_pixels",
    {
      pixels: locked,
      ...(opts.layer !== undefined ? { layer: opts.layer } : {}),
      ...(opts.frame !== undefined ? { frame: opts.frame } : {}),
    },
    { mutating: true, toolName: opts.toolName },
  );
  return { mode, result };
}

export function registerPixelArtTools(server: McpServer, router: Router): void {
  server.registerTool(
    "get_ascii",
    {
      description:
        "Read a layer, cel, or rectangle as an ASCII grid. Each glyph is one pixel. " +
        ASCII_FORMAT +
        " Pass the same text to draw_ascii. '.' means transparent. Change only the glyphs that are wrong. " +
        `Pass rect to read a chunk: at most ${MAX_ASCII_CELLS} cells, so a 320px-wide strip is about 51 rows and a 320x180 scene is read in pieces. ` +
        RULES_CORE_NOTE,
      inputSchema: {
        rect: rectShape,
        ...layerFrameShape,
      },
    },
    async ({ rect, layer, frame }) => {
      try {
        const area = await resolveArea(router, rect);
        if (area.width * area.height > MAX_ASCII_CELLS) {
          const chunk = Math.max(1, Math.floor(MAX_ASCII_CELLS / Math.max(1, area.width)));
          throw new Error(
            `ASCII view is ${area.width}x${area.height} (${area.width * area.height} cells). Pass a rect of at most ${MAX_ASCII_CELLS} cells, for example height ${chunk} at this width.`,
          );
        }
        const [rows, palette] = await Promise.all([
          readRegion(router, area, { layer, frame }),
          paletteOf(router),
        ]);
        const { mode } = await spriteInfo(router);
        return jsonOk(mode, {
          x: area.x,
          y: area.y,
          width: area.width,
          height: area.height,
          source: area.source,
          text: formatAscii({ x: area.x, y: area.y, rows, palette }),
        });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    "draw_ascii",
    {
      description:
        "Paint an ASCII grid from get_ascii in one undo step. " +
        ASCII_FORMAT +
        " Every cell is painted, including '.' as #00000000, so editing one glyph changes only that pixel. draw_pixel_art still skips its transparent character. " +
        RULES_CORE_NOTE,
      inputSchema: {
        text: z.string().min(1).max(200000).describe("ASCII grid text from get_ascii"),
        ...scopeShape,
        ...layerFrameShape,
      },
    },
    async ({ text, selection, scopeRect, mask, layer, frame }) => {
      try {
        const grid = parseAscii(text);
        if (grid.pixels.length > MAX_RASTER_PIXELS) {
          throw new Error(`ASCII grid has ${grid.pixels.length} pixels (max ${MAX_RASTER_PIXELS}).`);
        }
        const colors = await guardColors(router, grid.pixels.map((pixel) => pixel.color));
        const scope = await resolveScope(router, { selection, scopeRect, mask });
        const pixels = clipDraw(
          grid.pixels.map((pixel, index) => ({
            ...pixel,
            color: colors[index] ?? pixel.color,
          })),
          scope,
        );
        return await runBackendTool(
          router,
          "draw_pixels",
          { pixels, layer, frame, ...scopePayload(scope) },
          { mutating: true, toolName: "draw_ascii" },
        );
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    "apply_palette_preset",
    {
      description:
        `Replace the sprite palette with a built-in preset: pico-8, game-boy, cga, dusk-5, moss-5, or ink-4. One undo step. ${RULES_CORE_NOTE}`,
      inputSchema: {
        name: z.enum(PALETTE_PRESET_NAMES).describe("Preset name"),
      },
    },
    async ({ name }) =>
      runBackendTool(
        router,
        "set_palette",
        { colors: palettePreset(name) },
        { mutating: true, toolName: "apply_palette_preset" },
      ),
  );

  server.registerTool(
    "palette_lock",
    {
      description:
        `Read or set the palette lock. off leaves colors alone. reject makes drawing tools fail on a color that is not in the sprite palette. snap maps those colors to the nearest palette entry in OKLab. The lock lasts until the server restarts. ${RULES_CORE_NOTE}`,
      inputSchema: {
        mode: z
          .enum(["off", "reject", "snap"])
          .optional()
          .describe("New lock mode. Omit to read the current mode."),
      },
    },
    async ({ mode }) => {
      if (mode) setPaletteLock(mode);
      return jsonOk("none", { paletteLock: getPaletteLock() });
    },
  );

  server.registerTool(
    "palette_ramp",
    {
      description:
        `Build a 2 to 16 step ramp from a base color in OKLCH. Shadows shift toward blue-purple with a small saturation change. Highlights shift toward yellow and lose more saturation. Lightness rises from the first color to the last. Pass apply:true to replace the sprite palette. ${RULES_CORE_NOTE}`,
      inputSchema: {
        color: hexColorSchema.describe("Base color #RRGGBB or #RRGGBBAA"),
        steps: z.number().int().min(2).max(16).describe("Number of colors in the ramp"),
        apply: z.boolean().optional().describe("Replace the sprite palette with this ramp"),
      },
    },
    async ({ color, steps, apply }) => {
      try {
        const colors = paletteRamp(color, steps);
        if (apply) {
          return await runBackendTool(
            router,
            "set_palette",
            { colors },
            { mutating: true, toolName: "palette_ramp" },
          );
        }
        return jsonOk("none", { colors });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    "palette_analyze",
    {
      description:
        `Count palette colors and list hue ramps, near-duplicate colors, and ramp steps that are too close or jump. Also counts colors used in the current frame when the sprite is at most ${MAX_REGION_PIXELS} pixels. ${RULES_CORE_NOTE}`,
      inputSchema: { ...layerFrameShape },
    },
    async ({ layer, frame }) => {
      try {
        const { mode, info } = await spriteInfo(router);
        const palette = await paletteOf(router);
        const width = numberField(info.width);
        const height = numberField(info.height);
        let used: ReturnType<typeof analyzeColors> | { skipped: string };
        if (width * height > MAX_REGION_PIXELS || width < 1 || height < 1) {
          used = {
            skipped: `sprite is larger than ${MAX_REGION_PIXELS} pixels; pass a smaller sprite or use validate_sprite with a rect`,
          };
        } else {
          const rows = await readRegion(router, { x: 0, y: 0, width, height }, { layer, frame });
          used = analyzeColors(rows.flat());
        }
        return jsonOk(mode, {
          palette: analyzeColors(palette),
          used,
        });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    "validate_sprite",
    {
      description:
        `Lint a sprite, layer, or rectangle and return issues with coordinates. Pass rect to check a chunk of a large scene (up to ${MAX_REGION_PIXELS} pixels, so 320x180 fits). Checks off-palette pixels, stray pixels, doubled or broken outlines, equal-width banding, semi-transparent pixels, uneven stair steps, too many colors for the size, untagged frames, and uniform animation timing. tileable checks that opposite edges match. scene raises the color budget to at least 32 and reports orphans and banding as notes. Each issue has type, severity, x/y or a pixel list, and a short hint. ${RULES_CORE_NOTE}`,
      inputSchema: {
        rect: rectShape,
        tileable: z
          .boolean()
          .optional()
          .describe("When true, flag left/right and top/bottom edge pixels that do not match."),
        scene: z
          .boolean()
          .optional()
          .describe("Scene mode: color budget is at least 32, and orphans and banding are notes."),
        ...layerFrameShape,
      },
    },
    async ({ rect, layer, frame, tileable, scene }) => {
      try {
        const { mode, info } = await spriteInfo(router);
        const area = await resolveArea(router, rect);
        const rows = await readRegion(router, area, { layer, frame });
        const palette = await paletteOf(router);
        const frames = asArray<Record<string, unknown>>(info.frames).map((item) => ({
          frameNumber: numberField(item.frameNumber),
          durationMs: numberField(item.durationMs),
        }));
        const tags = asArray<Record<string, unknown>>(info.tags).map((item) => ({
          fromFrame: numberField(item.fromFrame),
          toFrame: numberField(item.toFrame),
        }));
        const issues = lintSprite({
          rows,
          originX: area.x,
          originY: area.y,
          palette,
          frames,
          tags,
          tileable: tileable === true,
          scene: scene === true,
        });
        return jsonOk(mode, {
          x: area.x,
          y: area.y,
          width: area.width,
          height: area.height,
          source: area.source,
          issueCount: issues.length,
          issues,
        });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    "recolor_shade",
    {
      description:
        `Move opaque pixels in a rectangle or the selection one or more steps darker or lighter along the palette ramp. The ramp is grouped by hue, so a warm color stays on its warm ramp. Pixels already at the end of the ramp stay put. One undo step. ${RULES_CORE_NOTE}`,
      inputSchema: {
        direction: z.enum(["darker", "lighter"]).describe("Which way to step along the ramp"),
        steps: z.number().int().min(1).max(8).optional().describe("How many ramp steps to move (default 1)"),
        rect: rectShape,
        ...layerFrameShape,
      },
    },
    async ({ direction, steps, rect, layer, frame }) => {
      try {
        const area = await resolveArea(router, rect);
        const [rows, palette] = await Promise.all([
          readRegion(router, area, { layer, frame }),
          paletteOf(router),
        ]);
        const changed = shadeGrid(rows, area.x, area.y, palette, direction, steps ?? 1);
        const painted = await paintChanged(router, changed, { layer, frame, toolName: "recolor_shade" });
        if (!painted) {
          const { mode } = await spriteInfo(router);
          return jsonOk(mode, { changed: 0, ...area });
        }
        return jsonOk(painted.mode, { changed: changed.length, ...area, result: painted.result });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    "snap_to_palette",
    {
      description:
        `Map every opaque pixel in a rectangle or the selection to the nearest sprite-palette color in OKLab. Transparent pixels stay transparent. One undo step. ${RULES_CORE_NOTE}`,
      inputSchema: {
        rect: rectShape,
        ...layerFrameShape,
      },
    },
    async ({ rect, layer, frame }) => {
      try {
        const area = await resolveArea(router, rect);
        const [rows, palette] = await Promise.all([
          readRegion(router, area, { layer, frame }),
          paletteOf(router),
        ]);
        const changed = snapGrid(rows, area.x, area.y, palette);
        const painted = await paintChanged(router, changed, { layer, frame, toolName: "snap_to_palette" });
        if (!painted) {
          const { mode } = await spriteInfo(router);
          return jsonOk(mode, { changed: 0, ...area });
        }
        return jsonOk(painted.mode, { changed: changed.length, ...area, result: painted.result });
      } catch (err) {
        return toolError(err);
      }
    },
  );
}
