import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Router } from "../backend.ts";
import { hexColorSchema, runBackendTool } from "./common.ts";
import { registerAction } from "./group.ts";

export function registerFrameTools(server: McpServer, router: Router): void {
  registerAction(server, {
    noun: "frame",
    action: "add",
    name: "add_frame",
    shape: {
      after: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe("1-based frame number after which to insert (defaults to active frame)"),
      copy: z
        .boolean()
        .optional()
        .describe("Copy cels from the source frame into the new frame (default true)"),
    },
    run: async ({ after, copy }) =>
      runBackendTool(
        router,
        "add_frame",
        {
          ...(after !== undefined ? { after } : {}),
          ...(copy !== undefined ? { copy } : {}),
        },
        { mutating: true, toolName: "add_frame" },
      ),
  });

  registerAction(server, {
    noun: "frame",
    action: "delete",
    name: "delete_frame",
    shape: {
      frame: z.number().int().min(1).describe("1-based frame number to delete"),
    },
    run: async ({ frame }) =>
      runBackendTool(router, "delete_frame", { frame }, { mutating: true, toolName: "delete_frame" }),
  });

  registerAction(server, {
    noun: "frame",
    action: "select",
    name: "set_active_frame",
    shape: {
      frame: z.number().int().min(1).describe("1-based frame number to activate"),
    },
    run: async ({ frame }) => runBackendTool(router, "set_active_frame", { frame }),
  });

  registerAction(server, {
    noun: "frame",
    action: "duration",
    name: "set_frame_duration",
    shape: {
      frame: z.number().int().min(1).describe("1-based frame number"),
      ms: z.number().int().min(1).max(60000).describe("Frame duration in milliseconds"),
    },
    run: async ({ frame, ms }) =>
      runBackendTool(
        router,
        "set_frame_duration",
        { frame, ms },
        { mutating: true, toolName: "set_frame_duration" },
      ),
  });

  registerAction(server, {
    noun: "frame",
    action: "tag-add",
    name: "add_tag",
    shape: {
      name: z.string().min(1),
      fromFrame: z.number().int().min(1),
      toFrame: z.number().int().min(1),
      aniDir: z.enum(["forward", "reverse", "pingpong"]).optional(),
      color: hexColorSchema.optional(),
    },
    run: async ({ name, fromFrame, toFrame, aniDir, color }) =>
      runBackendTool(
        router,
        "add_tag",
        {
          name,
          fromFrame,
          toFrame,
          ...(aniDir !== undefined ? { aniDir } : {}),
          ...(color !== undefined ? { color } : {}),
        },
        { mutating: true, toolName: "add_tag" },
      ),
  });

  registerAction(server, {
    noun: "frame",
    action: "tag-set",
    name: "set_tag",
    shape: {
      name: z.string().min(1),
      newName: z.string().min(1).optional(),
      fromFrame: z.number().int().min(1).optional(),
      toFrame: z.number().int().min(1).optional(),
      aniDir: z.enum(["forward", "reverse", "pingpong"]).optional(),
      color: hexColorSchema.optional(),
    },
    run: async ({ name, newName, fromFrame, toFrame, aniDir, color }) =>
      runBackendTool(
        router,
        "set_tag",
        {
          name,
          ...(newName !== undefined ? { newName } : {}),
          ...(fromFrame !== undefined ? { fromFrame } : {}),
          ...(toFrame !== undefined ? { toFrame } : {}),
          ...(aniDir !== undefined ? { aniDir } : {}),
          ...(color !== undefined ? { color } : {}),
        },
        { mutating: true, toolName: "set_tag" },
      ),
  });

  registerAction(server, {
    noun: "frame",
    action: "tag-delete",
    name: "delete_tag",
    shape: { name: z.string().min(1) },
    run: async ({ name }) =>
      runBackendTool(router, "delete_tag", { name }, { mutating: true, toolName: "delete_tag" }),
  });
}
