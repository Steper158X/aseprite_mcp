import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Router } from "../backend.ts";
import { ditherPixels, outlinePixels } from "../craft.ts";
import { MAX_RASTER_PIXELS } from "../raster.ts";
import { RULES_CORE_NOTE } from "../rules.ts";
import { hexColorSchema, layerFrameShape, runBackendTool, toolError } from "./common.ts";
import { guardColors } from "./palette-guard.ts";
import { readRegion } from "./pixel-art.ts";
import { clipDraw, resolveScope, scopePayload, scopeShape } from "./scope.ts";

function numberField(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
}

export function registerCraftTools(server: McpServer, router: Router): void {
  server.registerTool(
    "outline",
    {
      description:
        "Draw a 1px outline. outer rings the opaque pixels. inner recolors the opaque edge. sel-out rings only the bottom and right edges, for light from the top-left. Pass a color, or omit it to use the next darker palette color. selection, scopeRect, or mask limits the change. " +
        RULES_CORE_NOTE,
      inputSchema: {
        mode: z.enum(["outer", "inner", "sel-out"]).describe("Which edge to outline"),
        color: hexColorSchema.optional().describe("Outline color. Omit to use the next darker palette color."),
        ...scopeShape,
        ...layerFrameShape,
      },
    },
    async ({ mode, color, selection, scopeRect, mask, layer, frame }) => {
      try {
        const scope = await resolveScope(router, { selection, scopeRect, mask });
        const { result } = await router.call<Record<string, unknown>>("get_sprite_info", {});
        const width = numberField(result.width);
        const height = numberField(result.height);
        const area = scope?.rect ?? { x: 0, y: 0, width, height };
        const rows = await readRegion(router, area, { layer, frame });
        const { result: paletteResult } = await router.call<Record<string, unknown>>("get_palette", {});
        let pixels = outlinePixels(rows, {
          mode,
          color,
          palette: Array.isArray(paletteResult.colors) ? (paletteResult.colors as string[]) : [],
          originX: area.x,
          originY: area.y,
        });
        pixels = clipDraw(pixels, scope?.mask ? { mask: scope.mask } : null);
        if (pixels.length > MAX_RASTER_PIXELS) {
          throw new Error(`Outline would change ${pixels.length} pixels (max ${MAX_RASTER_PIXELS}). Pass a smaller rect.`);
        }
        if (pixels.length === 0) return runBackendTool(router, "get_sprite_info", {});
        const colors = await guardColors(router, pixels.map((pixel) => pixel.color));
        const locked = pixels.map((pixel, index) => ({ ...pixel, color: colors[index] ?? pixel.color }));
        return await runBackendTool(
          router,
          "draw_pixels",
          { pixels: locked, layer, frame },
          { mutating: true, toolName: "outline" },
        );
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    "dither",
    {
      description:
        "Fill a region with an ordered 2x2 or 4x4 dither between two colors. mix is the share of the first color, from 0 to 1. selection, scopeRect, or mask limits the fill. " +
        RULES_CORE_NOTE,
      inputSchema: {
        pattern: z.enum(["2x2", "4x4"]).describe("Bayer pattern"),
        colorA: hexColorSchema.describe("First color"),
        colorB: hexColorSchema.describe("Second color"),
        mix: z.number().min(0).max(1).optional().describe("Share of colorA (default 0.5)"),
        ...scopeShape,
        ...layerFrameShape,
      },
    },
    async ({ pattern, colorA, colorB, mix, selection, scopeRect, mask, layer, frame }) => {
      try {
        const scope = await resolveScope(router, { selection, scopeRect, mask });
        const { result } = await router.call<Record<string, unknown>>("get_sprite_info", {});
        const area = scope?.rect ?? {
          x: 0,
          y: 0,
          width: numberField(result.width),
          height: numberField(result.height),
        };
        const [lockedA, lockedB] = await guardColors(router, [colorA, colorB]);
        let pixels = ditherPixels(area.width, area.height, {
          pattern,
          colorA: lockedA ?? colorA,
          colorB: lockedB ?? colorB,
          mix,
          originX: area.x,
          originY: area.y,
          mask: scope?.mask,
        });
        pixels = clipDraw(pixels, scope);
        if (pixels.length > MAX_RASTER_PIXELS) {
          throw new Error(`Dither would change ${pixels.length} pixels (max ${MAX_RASTER_PIXELS}). Pass a smaller rect.`);
        }
        return await runBackendTool(
          router,
          "draw_pixels",
          { pixels, layer, frame, ...scopePayload(scope) },
          { mutating: true, toolName: "dither" },
        );
      } catch (err) {
        return toolError(err);
      }
    },
  );
}
