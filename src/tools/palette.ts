import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Router } from "../backend.ts";
import { asArray } from "../protocol.ts";
import { hexColorSchema, jsonOk, runBackendTool, toolError } from "./common.ts";
import { registerAction } from "./group.ts";

export function registerPaletteTools(server: McpServer, router: Router): void {
  registerAction(server, {
    noun: "palette",
    action: "get",
    name: "get_palette",
    shape: {},
    run: async () => {
      try {
        const { mode, result } = await router.call<Record<string, unknown>>("get_palette", {});
        return jsonOk(mode, {
          size: result.size,
          colors: asArray(result.colors),
        });
      } catch (err) {
        return toolError(err);
      }
    },
  });

  registerAction(server, {
    noun: "palette",
    action: "set",
    name: "set_palette",
    shape: {
      colors: z
        .array(hexColorSchema)
        .min(1)
        .max(256)
        .describe("Ordered array of 1-256 hex colors (#RRGGBB or #RRGGBBAA)"),
    },
    run: async ({ colors }) =>
      runBackendTool(router, "set_palette", { colors }, { mutating: true, toolName: "set_palette" }),
  });

  registerAction(server, {
    noun: "palette",
    action: "set-color",
    name: "set_palette_color",
    shape: {
      index: z.number().int().min(0).max(255),
      color: hexColorSchema,
    },
    run: async ({ index, color }) =>
      runBackendTool(
        router,
        "set_palette_color",
        { index, color },
        { mutating: true, toolName: "set_palette_color" },
      ),
  });
}
