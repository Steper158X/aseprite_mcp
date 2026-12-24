import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Router } from "../backend.ts";
import { layoutBitmapText, type BitmapFontName, type TextAlign } from "../bitmap-font.ts";
import { writeBrief, type PixelSpec } from "../brief.ts";
import { normalizeHex } from "../color.ts";
import { palettePreset } from "../palette-presets.ts";
import { MAX_RASTER_PIXELS } from "../raster.ts";
import { RULES_CORE_NOTE } from "../rules.ts";
import { asArray, assertPathAllowed } from "../protocol.ts";
import { spriteTemplate, SPRITE_TEMPLATES, type SpriteTemplateName } from "../templates.ts";
import { tileCells, tileGuidePixels, tileSeams } from "../tiles.ts";
import { hexColorSchema, jsonOk, layerFrameShape, runBackendTool, toolError } from "./common.ts";
import { guardColors } from "./palette-guard.ts";
import { readRegion } from "./pixel-art.ts";

const TEMPLATE_NAMES = Object.keys(SPRITE_TEMPLATES) as [SpriteTemplateName, ...SpriteTemplateName[]];

function numberField(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
}

export function registerMakeTools(server: McpServer, router: Router): void {
  server.registerTool(
    "new_sprite_from_template",
    {
      description:
        "Create a sprite from a size template: character 16, 32, or 64, a 320x180 scene, or a 16 or 32 tile. Sets the canvas, palette, layer stack, and brief. " +
        RULES_CORE_NOTE,
      inputSchema: {
        template: z.enum(TEMPLATE_NAMES).describe("Template name"),
        subject: z.string().min(1).optional().describe("Replace the template subject in the brief"),
      },
    },
    async ({ template, subject }) => {
      try {
        const spec = spriteTemplate(template);
        const brief: PixelSpec = subject ? { ...spec.brief, subject } : spec.brief;
        const created = await router.call<Record<string, unknown>>(
          "new_sprite",
          { width: spec.width, height: spec.height },
          { mutating: true, toolName: "new_sprite_from_template" },
        );
        await router.call(
          "set_palette",
          { colors: palettePreset(spec.palette) },
          { mutating: true, toolName: "new_sprite_from_template" },
        );
        const info = created.result;
        const first = asArray<Record<string, unknown>>(info.layers)[0];
        const firstName = typeof first?.name === "string" ? first.name : "";
        const [head, ...rest] = spec.layers;
        if (head && firstName && firstName !== head) {
          await router.call(
            "set_layer_props",
            { name: firstName, newName: head, ...(head === "guides" ? { role: "guide" } : {}) },
            { mutating: true, toolName: "new_sprite_from_template" },
          );
        }
        for (const name of rest) {
          await router.call("add_layer", { name }, { mutating: true, toolName: "new_sprite_from_template" });
        }
        const artLayer = spec.layers.find((name) => name !== "guides");
        if (artLayer) await router.call("set_active_layer", { name: artLayer });
        const data = writeBrief("", brief);
        await router.call("set_sprite_data", { data }, { mutating: true, toolName: "new_sprite_from_template" });
        return jsonOk(created.mode, { template: spec.name, width: spec.width, height: spec.height, layers: spec.layers, activeLayer: artLayer, brief });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    "create_tile_grid",
    {
      description:
        "Create a new sprite tiled into equal cells and draw the grid on a guides layer, which stays out of exports. Draw on Layer 1. " + RULES_CORE_NOTE,
      inputSchema: {
        columns: z.number().int().min(1).max(64),
        rows: z.number().int().min(1).max(64),
        tile: z.number().int().min(1).max(256).describe("Tile size in pixels"),
      },
    },
    async ({ columns, rows, tile }) => {
      try {
        const cells = tileCells(columns, rows, tile);
        const width = columns * tile;
        const height = rows * tile;
        const created = await router.call(
          "new_sprite",
          { width, height },
          { mutating: true, toolName: "create_tile_grid" },
        );
        await router.call(
          "add_layer",
          { name: "guides", role: "guide" },
          { mutating: true, toolName: "create_tile_grid" },
        );
        const pixels = tileGuidePixels(columns, rows, tile);
        for (let start = 0; start < pixels.length; start += MAX_RASTER_PIXELS) {
          await router.call(
            "draw_pixels",
            { pixels: pixels.slice(start, start + MAX_RASTER_PIXELS), layer: "guides" },
            { mutating: true, toolName: "create_tile_grid" },
          );
        }
        const artLayer = asArray<Record<string, unknown>>((created.result as Record<string, unknown>).layers)[0]?.name;
        if (typeof artLayer === "string") await router.call("set_active_layer", { name: artLayer });
        return jsonOk(created.mode, { width, height, tile, columns, rows, cells });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    "check_tile_seams",
    {
      description:
        "Check every tile in the sprite. A tile fails when its opposite edges do not match. " + RULES_CORE_NOTE,
      inputSchema: {
        tile: z.number().int().min(1).max(256).describe("Tile size in pixels"),
        ...layerFrameShape,
      },
    },
    async ({ tile, layer, frame }) => {
      try {
        const { mode, result } = await router.call<Record<string, unknown>>("get_sprite_info", {});
        const width = numberField(result.width);
        const height = numberField(result.height);
        const pixelRows = await readRegion(router, { x: 0, y: 0, width, height }, { layer, frame });
        const seams = tileSeams(pixelRows, tile);
        return jsonOk(mode, {
          tile,
          columns: width / tile,
          rows: height / tile,
          failed: seams.filter((cell) => cell.issues.length > 0),
        });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    "export_tilesheet",
    {
      description:
        "Export the sprite as a PNG tilesheet and return the cell grid for a tile size. Reference layers stay out of the export. " +
        RULES_CORE_NOTE,
      inputSchema: {
        path: z.string().min(1).describe("Destination PNG path"),
        tile: z.number().int().min(1).max(256),
      },
    },
    async ({ path, tile }) => {
      try {
        const allowed = assertPathAllowed(path);
        const { mode, result } = await router.call<Record<string, unknown>>("get_sprite_info", {});
        const width = numberField(result.width);
        const height = numberField(result.height);
        if (width % tile !== 0 || height % tile !== 0) {
          throw new Error(`Sprite ${width}x${height} is not a grid of ${tile}px tiles`);
        }
        const saved = await router.call<Record<string, unknown>>(
          "save_sprite",
          { path: allowed, copyOnly: true },
          { mutating: true, toolName: "export_tilesheet" },
        );
        return jsonOk(mode, {
          path: saved.result.path ?? allowed,
          tile,
          columns: width / tile,
          rows: height / tile,
          cells: tileCells(width / tile, height / tile, tile),
        });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    "draw_text_bitmap",
    {
      description:
        "Draw text with the built-in 3x5 or 5x7 pixel font. Printable ASCII only, one pixel of space between glyphs. alignment is inside width, which defaults to the text width. " +
        RULES_CORE_NOTE,
      inputSchema: {
        text: z.string().min(1).max(2000),
        font: z.enum(["3x5", "5x7"]).optional().describe("Font size (default 3x5)"),
        color: hexColorSchema,
        x: z.number().int().optional(),
        y: z.number().int().optional(),
        align: z.enum(["left", "center", "right"]).optional(),
        width: z.number().int().min(1).optional().describe("Alignment box width in pixels"),
        ...layerFrameShape,
      },
    },
    async ({ text, font, color, x, y, align, width, layer, frame }) => {
      try {
        const [locked] = await guardColors(router, [color]);
        const pixels = layoutBitmapText({
          text,
          font: (font ?? "3x5") as BitmapFontName,
          color: normalizeHex(locked ?? color),
          x: x ?? 0,
          y: y ?? 0,
          align: align as TextAlign | undefined,
          width,
        });
        if (pixels.length > MAX_RASTER_PIXELS) {
          throw new Error(`Text is ${pixels.length} pixels (max ${MAX_RASTER_PIXELS}).`);
        }
        if (pixels.length === 0) return jsonOk("none", { drawn: 0 });
        return await runBackendTool(
          router,
          "draw_pixels",
          { pixels, layer, frame },
          { mutating: true, toolName: "draw_text_bitmap" },
        );
      } catch (err) {
        return toolError(err);
      }
    },
  );
}
