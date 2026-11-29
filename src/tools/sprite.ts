import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Router } from "../backend.ts";
import { asArray, assertPathAllowed, normalizeLayerTree } from "../protocol.ts";
import { jsonOk, runBackendTool, toolError } from "./common.ts";
import { registerAction } from "./group.ts";

export function registerSpriteTools(server: McpServer, router: Router): void {
  registerAction(server, {
    noun: "sprite",
    action: "info",
    name: "get_sprite_info",
    shape: {},
    run: async () => {
      try {
        const { mode, result } = await router.call<Record<string, unknown>>("get_sprite_info", {});
        return jsonOk(mode, {
          ...result,
          layers: normalizeLayerTree(result.layers),
          frames: asArray(result.frames),
          tags: asArray(result.tags),
        });
      } catch (err) {
        return toolError(err);
      }
    },
  });

  registerAction(server, {
    noun: "sprite",
    action: "list",
    name: "list_sprites",
    shape: {},
    run: async () => {
      try {
        const { mode, result } = await router.call<Record<string, unknown>>("list_sprites", {});
        return jsonOk(mode, {
          sprites: asArray(result.sprites),
        });
      } catch (err) {
        return toolError(err);
      }
    },
  });

  registerAction(server, {
    noun: "sprite",
    action: "select",
    name: "set_active_sprite",
    shape: {
        index: z.number().int().min(1).optional().describe("1-based sprite index from list_sprites"),
        filename: z.string().min(1).optional().describe("Full path or base filename of the open sprite"),
    },
    run: async ({ index, filename }) => {
      if (index === undefined && filename === undefined) {
        return toolError("Provide either index or filename");
      }
      if (index !== undefined && filename !== undefined) {
        return toolError("Provide only one of index or filename");
      }
      return runBackendTool(
        router,
        "set_active_sprite",
        {
          ...(index !== undefined ? { index } : {}),
          ...(filename !== undefined ? { filename } : {}),
        },
        { mutating: false },
      );
    },
  });

  registerAction(server, {
    noun: "sprite",
    action: "resize",
    name: "resize_sprite",
    shape: {
      width: z.number().int().min(1).max(65535),
      height: z.number().int().min(1).max(65535),
    },
    run: async ({ width, height }) =>
      runBackendTool(router, "resize_sprite", { width, height }, { mutating: true, toolName: "resize_sprite" }),
  });

  registerAction(server, {
    noun: "sprite",
    action: "new",
    name: "new_sprite",
    shape: {
        width: z.number().int().min(1).max(4096).describe("Canvas width in pixels"),
        height: z.number().int().min(1).max(4096).describe("Canvas height in pixels"),
        colorMode: z
          .enum(["rgb", "gray", "indexed"])
          .optional()
          .describe("Color mode: rgb (default), gray, or indexed"),
    },
    run: async ({ width, height, colorMode }) =>
      runBackendTool(
        router,
        "new_sprite",
        { width, height, ...(colorMode ? { colorMode } : {}) },
        { mutating: true, toolName: "new_sprite" },
      ),
  });

  registerAction(server, {
    noun: "sprite",
    action: "open",
    name: "open_sprite",
    shape: {
      path: z.string().min(1).describe("Absolute or relative file path to open"),
    },
    run: async ({ path }) => {
      try {
        const allowed = assertPathAllowed(path);
        return await runBackendTool(
          router,
          "open_sprite",
          { path: allowed },
          { mutating: true, toolName: "open_sprite" },
        );
      } catch (err) {
        return toolError(err);
      }
    },
  });

  registerAction(server, {
    noun: "sprite",
    action: "save",
    name: "save_sprite",
    shape: {
        path: z
          .string()
          .min(1)
          .optional()
          .describe("Optional destination path (.aseprite, .png, .gif, etc.)"),
        frame: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe("1-based frame to export. Omit for the active frame, or every frame of a gif/webp."),
        loop: z
          .boolean()
          .optional()
          .describe("Animation loop for gif and webp. Defaults to true."),
    },
    run: async ({ path, frame, loop }) => {
      try {
        const params: Record<string, unknown> = {};
        if (path !== undefined) params.path = assertPathAllowed(path);
        if (frame !== undefined) params.frame = frame;
        if (loop !== undefined) params.loop = loop;
        return await runBackendTool(router, "save_sprite", params, {
          mutating: true,
          toolName: "save_sprite",
        });
      } catch (err) {
        return toolError(err);
      }
    },
  });

  registerAction(server, {
    noun: "sprite",
    action: "crop",
    name: "crop_sprite",
    shape: {
        x: z.number().int(),
        y: z.number().int(),
        width: z.number().int().min(1).max(65535),
        height: z.number().int().min(1).max(65535),
    },
    run: async ({ x, y, width, height }) =>
      runBackendTool(
        router,
        "crop_sprite",
        { x, y, width, height },
        { mutating: true, toolName: "crop_sprite" },
      ),
  });

  registerAction(server, {
    noun: "sprite",
    action: "flip",
    name: "flip_sprite",
    shape: {
      orientation: z.enum(["horizontal", "vertical"]),
    },
    run: async ({ orientation }) =>
      runBackendTool(
        router,
        "flip_sprite",
        { orientation },
        { mutating: true, toolName: "flip_sprite" },
      ),
  });

  registerAction(server, {
    noun: "sprite",
    action: "rotate",
    name: "rotate_sprite",
    shape: {
      angle: z.union([z.literal(90), z.literal(180), z.literal(270)]),
    },
    run: async ({ angle }) =>
      runBackendTool(router, "rotate_sprite", { angle }, { mutating: true, toolName: "rotate_sprite" }),
  });

  registerAction(server, {
    noun: "sprite",
    action: "export",
    name: "export_spritesheet",
    shape: {
        path: z.string().min(1).describe("Destination PNG path"),
        layout: z
          .enum(["horizontal", "vertical", "rows", "columns", "packed"])
          .optional()
          .describe("Sheet layout (default horizontal)"),
        tag: z.string().min(1).optional().describe("Export only this animation tag"),
        padding: z.number().int().min(0).max(256).optional().describe("Padding between frames in pixels"),
        dataPath: z.string().min(1).optional().describe("Optional JSON metadata path"),
    },
    run: async ({ path, layout, tag, padding, dataPath }) => {
      try {
        return await runBackendTool(
          router,
          "export_spritesheet",
          {
            path: assertPathAllowed(path),
            ...(layout !== undefined ? { layout } : {}),
            ...(tag !== undefined ? { tag } : {}),
            ...(padding !== undefined ? { padding } : {}),
            ...(dataPath !== undefined ? { dataPath: assertPathAllowed(dataPath) } : {}),
          },
          { toolName: "export_spritesheet" },
        );
      } catch (err) {
        return toolError(err);
      }
    },
  });
}
