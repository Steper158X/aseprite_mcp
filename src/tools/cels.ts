import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Router } from "../backend.ts";
import { layerFrameShape, runBackendTool } from "./common.ts";
import { registerAction } from "./group.ts";

export function registerCelTools(server: McpServer, router: Router): void {
  registerAction(server, {
    noun: "cel",
    action: "selection-set",
    name: "set_selection",
    shape: {
        x: z.number().int().optional(),
        y: z.number().int().optional(),
        width: z.number().int().min(1).optional(),
        height: z.number().int().min(1).optional(),
        clear: z.boolean().optional().describe("Clear the selection instead of setting a rectangle"),
    },
    run: async ({ x, y, width, height, clear }) =>
      runBackendTool(
        router,
        "set_selection",
        {
          ...(x !== undefined ? { x } : {}),
          ...(y !== undefined ? { y } : {}),
          ...(width !== undefined ? { width } : {}),
          ...(height !== undefined ? { height } : {}),
          ...(clear !== undefined ? { clear } : {}),
        },
        { mutating: true, toolName: "set_selection" },
      ),
  });

  registerAction(server, {
    noun: "cel",
    action: "selection-get",
    name: "get_selection",
    shape: {},
    run: async () => runBackendTool(router, "get_selection", {}),
  });

  registerAction(server, {
    noun: "cel",
    action: "get",
    name: "get_cel",
    shape: { ...layerFrameShape },
    run: async ({ layer, frame }) => runBackendTool(router, "get_cel", { layer, frame }),
  });

  registerAction(server, {
    noun: "cel",
    action: "props",
    name: "set_cel_props",
    shape: {
        ...layerFrameShape,
        x: z.number().int().optional(),
        y: z.number().int().optional(),
        opacity: z.number().int().min(0).max(255).optional(),
    },
    run: async ({ layer, frame, x, y, opacity }) =>
      runBackendTool(
        router,
        "set_cel_props",
        {
          layer,
          frame,
          ...(x !== undefined ? { x } : {}),
          ...(y !== undefined ? { y } : {}),
          ...(opacity !== undefined ? { opacity } : {}),
        },
        { mutating: true, toolName: "set_cel_props" },
      ),
  });

  registerAction(server, {
    noun: "cel",
    action: "link",
    name: "link_cels",
    shape: {
        layer: z.string().min(1).optional(),
        frame: z.number().int().min(1),
        sourceLayer: z.string().min(1).optional(),
        sourceFrame: z.number().int().min(1),
    },
    run: async ({ layer, frame, sourceLayer, sourceFrame }) =>
      runBackendTool(
        router,
        "link_cels",
        {
          frame,
          sourceFrame,
          ...(layer !== undefined ? { layer } : {}),
          ...(sourceLayer !== undefined ? { sourceLayer } : {}),
        },
        { mutating: true, toolName: "link_cels" },
      ),
  });

  registerAction(server, {
    noun: "cel",
    action: "unlink",
    name: "unlink_cel",
    shape: { ...layerFrameShape },
    run: async ({ layer, frame }) =>
      runBackendTool(
        router,
        "unlink_cel",
        { layer, frame },
        { mutating: true, toolName: "unlink_cel" },
      ),
  });
}
