import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Router } from "../backend.ts";
import { asArray } from "../protocol.ts";
import { jsonOk, runBackendTool, toolError } from "./common.ts";
import { registerAction } from "./group.ts";

const BLEND_MODES = [
  "normal",
  "multiply",
  "screen",
  "overlay",
  "darken",
  "lighten",
  "color_dodge",
  "color_burn",
  "hard_light",
  "soft_light",
  "difference",
  "exclusion",
  "hue",
  "saturation",
  "color",
  "luminosity",
  "addition",
  "subtract",
  "divide",
] as const;

export function registerLayerTools(server: McpServer, router: Router): void {
  registerAction(server, {
    noun: "layer",
    action: "add",
    name: "add_layer",
    shape: {
        name: z.string().min(1).describe("Name of the new layer. Must be unique in the sprite."),
        group: z.boolean().optional().describe("Create a group layer instead of an image layer (default false)"),
        parent: z
          .string()
          .min(1)
          .optional()
          .describe("Parent group name or Group/Name path. Omit to add at the sprite root."),
    },
    run: async ({ name, group, parent }) => {
      try {
        const { mode, result } = await router.call<Record<string, unknown>>(
          "add_layer",
          { name, ...(group !== undefined ? { group } : {}), ...(parent !== undefined ? { parent } : {}) },
          { mutating: true, toolName: "add_layer" },
        );
        return jsonOk(mode, { ...result, layers: asArray(result.layers) });
      } catch (err) {
        return toolError(err);
      }
    },
  });

  registerAction(server, {
    noun: "layer",
    action: "delete",
    name: "delete_layer",
    shape: {
        name: z.string().min(1).describe("Layer name or Group/Name path"),
    },
    run: async ({ name }) => {
      try {
        const { mode, result } = await router.call<Record<string, unknown>>(
          "delete_layer",
          { name },
          { mutating: true, toolName: "delete_layer" },
        );
        return jsonOk(mode, { ...result, layers: asArray(result.layers) });
      } catch (err) {
        return toolError(err);
      }
    },
  });

  registerAction(server, {
    noun: "layer",
    action: "select",
    name: "set_active_layer",
    shape: {
        name: z.string().min(1).describe("Layer name or Group/Name path"),
    },
    run: async ({ name }) => runBackendTool(router, "set_active_layer", { name }),
  });

  registerAction(server, {
    noun: "layer",
    action: "props",
    name: "set_layer_props",
    shape: {
      name: z.string().min(1).describe("Layer name or Group/Name path"),
      newName: z.string().min(1).optional().describe("Optional new name for the layer"),
      visible: z.boolean().optional().describe("Layer visibility"),
      opacity: z.number().int().min(0).max(255).optional().describe("Layer opacity (0-255)"),
      blendMode: z.enum(BLEND_MODES).optional().describe("Layer blend mode (not valid for group layers)"),
    },
    run: async ({ name, newName, visible, opacity, blendMode }) =>
      runBackendTool(
        router,
        "set_layer_props",
        {
          name,
          ...(newName !== undefined ? { newName } : {}),
          ...(visible !== undefined ? { visible } : {}),
          ...(opacity !== undefined ? { opacity } : {}),
          ...(blendMode !== undefined ? { blendMode } : {}),
        },
        { mutating: true, toolName: "set_layer_props" },
      ),
  });

  registerAction(server, {
    noun: "layer",
    action: "move",
    name: "move_layer",
    shape: {
      name: z.string().min(1).describe("Layer name or Group/Name path"),
      before: z.string().min(1).optional().describe("Place this layer just before the named layer"),
      after: z.string().min(1).optional().describe("Place this layer just after the named layer"),
      parent: z.string().min(1).optional().describe("Move into this group. Use an empty parent to leave it unset."),
      stackIndex: z.number().int().min(0).optional().describe("0-based index within the parent"),
    },
    run: async ({ name, before, after, parent, stackIndex }) =>
      runBackendTool(
        router,
        "move_layer",
        {
          name,
          ...(before !== undefined ? { before } : {}),
          ...(after !== undefined ? { after } : {}),
          ...(parent !== undefined ? { parent } : {}),
          ...(stackIndex !== undefined ? { stackIndex } : {}),
        },
        { mutating: true, toolName: "move_layer" },
      ),
  });

  registerAction(server, {
    noun: "layer",
    action: "duplicate",
    name: "duplicate_layer",
    shape: {
      name: z.string().min(1).describe("Layer name or Group/Name path"),
      newName: z.string().min(1).optional().describe("Name for the copy. Must be unique."),
    },
    run: async ({ name, newName }) =>
      runBackendTool(
        router,
        "duplicate_layer",
        { name, ...(newName !== undefined ? { newName } : {}) },
        { mutating: true, toolName: "duplicate_layer" },
      ),
  });
}
