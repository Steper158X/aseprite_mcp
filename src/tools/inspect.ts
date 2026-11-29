import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Router } from "../backend.ts";
import { asArray } from "../protocol.ts";
import { RULES_CORE_NOTE } from "../rules.ts";
import { jsonOk, toolError } from "./common.ts";

export function registerInspectTools(server: McpServer, router: Router): void {
  server.registerTool(
    "get_screenshot",
    {
      description:
        `Render the active sprite (or one layer) with nearest-neighbor scaling so pixels stay crisp. Pass rect to crop first and then scale that region toward maxSize, which zooms a piece of a large scene. Omit rect to fit the whole sprite. The long side is scaled toward maxSize (default 1024): smaller images are scaled up, larger ones down. Pass grid to draw a 1px lattice on the preview image only. ${RULES_CORE_NOTE}`,
      inputSchema: {
        rect: z
          .object({
            x: z.number().int().min(0).describe("Crop left, 0-based"),
            y: z.number().int().min(0).describe("Crop top, 0-based"),
            width: z.number().int().min(1).describe("Crop width in pixels"),
            height: z.number().int().min(1).describe("Crop height in pixels"),
          })
          .optional()
          .describe("Crop to this rectangle before scaling so the region fills maxSize. Omit to fit the whole sprite."),
        frame: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe("1-based frame number to render (defaults to active frame)"),
        scale: z
          .number()
          .int()
          .min(1)
          .max(64)
          .optional()
          .describe("Optional integer scale. When omitted, the image is fit to maxSize."),
        maxSize: z
          .number()
          .int()
          .min(1)
          .max(4096)
          .optional()
          .describe("Longest side of the returned PNG in pixels (default 1024). Smaller sprites are scaled up with nearest-neighbor; larger ones are scaled down."),
        grid: z
          .boolean()
          .optional()
          .describe("Draw a 1px lattice on the preview after scaling. Requires a scale of at least 2. Does not modify the sprite."),
        layer: z
          .string()
          .min(1)
          .optional()
          .describe("Render only this layer (name or Group/Name path). Omit for the flattened sprite."),
      },
    },
    async ({ rect, frame, scale, maxSize, grid, layer }) => {
      try {
        const rendered = await router.render({
          frame,
          scale,
          maxSize: maxSize ?? 1024,
          ...(grid ? { grid: true } : {}),
          ...(rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : {}),
          layer,
        });
        return {
          content: [
            {
              type: "image",
              data: Buffer.from(rendered.png).toString("base64"),
              mimeType: "image/png",
            },
            {
              type: "text",
              text: JSON.stringify({
                mode: rendered.mode,
                width: rendered.width,
                height: rendered.height,
                spriteWidth: rendered.spriteWidth,
                spriteHeight: rendered.spriteHeight,
                scale: rendered.scale,
                frame: rendered.frame,
                grid: grid === true,
                ...(rendered.cropX !== undefined
                  ? {
                      cropX: rendered.cropX,
                      cropY: rendered.cropY,
                      cropWidth: rendered.cropWidth,
                      cropHeight: rendered.cropHeight,
                    }
                  : {}),
              }),
            },
          ],
        };
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    "preview_tiled",
    {
      description:
        "Repeat a cel or rectangle in a square (default 3x3) and return that as a nearest-neighbor screenshot. Pass rect to tile a region; omit it to tile the whole sprite or one layer. The repeat happens before scaling, and the sprite is not modified. Use it to see tile and parallax seams. " +
        `${RULES_CORE_NOTE} See rules://landscape.`,
      inputSchema: {
        repeats: z
          .number()
          .int()
          .min(2)
          .max(4)
          .optional()
          .describe("How many copies along each side (default 3, so 3x3)."),
        rect: z
          .object({
            x: z.number().int().min(0).describe("Region left, 0-based"),
            y: z.number().int().min(0).describe("Region top, 0-based"),
            width: z.number().int().min(1).describe("Region width in pixels"),
            height: z.number().int().min(1).describe("Region height in pixels"),
          })
          .optional()
          .describe("Tile this rectangle. Omit to tile the whole sprite or layer."),
        frame: z.number().int().min(1).optional().describe("1-based frame (defaults to the active frame)"),
        scale: z.number().int().min(1).max(64).optional().describe("Integer scale. Omit to fit maxSize."),
        maxSize: z
          .number()
          .int()
          .min(1)
          .max(4096)
          .optional()
          .describe("Longest side of the returned PNG (default 1024)."),
        layer: z.string().min(1).optional().describe("Tile only this layer. Omit for the flattened sprite."),
      },
    },
    async ({ repeats, rect, frame, scale, maxSize, layer }) => {
      try {
        const tile = repeats ?? 3;
        const rendered = await router.render({
          frame,
          scale,
          maxSize: maxSize ?? 1024,
          tile,
          ...(rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : {}),
          layer,
        });
        return {
          content: [
            {
              type: "image",
              data: Buffer.from(rendered.png).toString("base64"),
              mimeType: "image/png",
            },
            {
              type: "text",
              text: JSON.stringify({
                mode: rendered.mode,
                width: rendered.width,
                height: rendered.height,
                spriteWidth: rendered.spriteWidth,
                spriteHeight: rendered.spriteHeight,
                scale: rendered.scale,
                frame: rendered.frame,
                tile: rendered.tile ?? tile,
                ...(rendered.cropX !== undefined
                  ? {
                      cropX: rendered.cropX,
                      cropY: rendered.cropY,
                      cropWidth: rendered.cropWidth,
                      cropHeight: rendered.cropHeight,
                    }
                  : {}),
              }),
            },
          ],
        };
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    "get_pixels",
    {
      description:
        "Read raw #RRGGBBAA hex pixel values for a rectangular region (max 256x256) of the active sprite, either flattened (default) or from a specific layer. Out-of-bounds pixels return #00000000.",
      inputSchema: {
        x: z.number().int().describe("Top-left 0-based X coordinate"),
        y: z.number().int().describe("Top-left 0-based Y coordinate"),
        width: z.number().int().min(1).max(256).describe("Region width in pixels (1-256)"),
        height: z.number().int().min(1).max(256).describe("Region height in pixels (1-256)"),
        layer: z
          .string()
          .optional()
          .describe("Optional layer name; if provided and flattened is not true, reads only that layer"),
        flattened: z
          .boolean()
          .optional()
          .describe("Read flattened composite image (default true unless layer is specified)"),
        frame: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe("1-based frame number (defaults to active frame)"),
      },
    },
    async ({ x, y, width, height, layer, flattened, frame }) => {
      try {
        const { mode, result } = await router.call<Record<string, unknown>>("get_pixels", {
          x,
          y,
          width,
          height,
          ...(layer !== undefined ? { layer } : {}),
          ...(flattened !== undefined ? { flattened } : {}),
          ...(frame !== undefined ? { frame } : {}),
        });
        return jsonOk(mode, {
          ...result,
          rows: asArray<string[]>(result.rows).map((r) => asArray<string>(r)),
        });
      } catch (err) {
        return toolError(err);
      }
    },
  );
}
