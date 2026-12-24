import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  ONION_NEXT,
  ONION_PREVIOUS,
  POSE_SIZES,
  poseGuides,
  timingPreset,
  type PoseCycle,
  type PoseSize,
  type TimingPreset,
} from "../animation.ts";
import type { Router } from "../backend.ts";
import { readFileBytes } from "../fs-utils.ts";
import { asArray } from "../protocol.ts";
import { MAX_RASTER_PIXELS } from "../raster.ts";
import { RULES_CORE_NOTE } from "../rules.ts";
import { jsonOk, toolError } from "./common.ts";

function numberField(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
}

async function previewPng(
  router: Router,
  method: string,
  params: Record<string, unknown>,
) {
  const dir = mkdtempSync(join(tmpdir(), "aseprite-mcp-motion-"));
  const outPath = join(dir, "preview.png");
  try {
    const { mode, result } = await router.call<Record<string, unknown>>(method, { ...params, outPath });
    const png = await readFileBytes(outPath);
    return {
      content: [
        { type: "image" as const, data: Buffer.from(png).toString("base64"), mimeType: "image/png" },
        { type: "text" as const, text: JSON.stringify({ mode, ...result, path: undefined }, null, 2) },
      ],
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function registerMotionTools(server: McpServer, router: Router): void {
  server.registerTool(
    "filmstrip",
    {
      description:
        "Lay the sprite's frames side by side in one screenshot, with a 1px gap. At most 16 frames. The sprite is not modified. " +
        RULES_CORE_NOTE,
      inputSchema: {
        limit: z.number().int().min(1).max(16).optional().describe("How many frames to include (default all, max 16)"),
      },
    },
    async ({ limit }) => {
      try {
        return await previewPng(router, "filmstrip", limit !== undefined ? { limit } : {});
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    "onion_preview",
    {
      description:
        "Return one screenshot of a frame with the previous frame tinted cool and the next frame tinted warm underneath it. The sprite is not modified. " +
        RULES_CORE_NOTE,
      inputSchema: {
        frame: z.number().int().min(1).optional().describe("1-based frame (defaults to the active frame)"),
      },
    },
    async ({ frame }) => {
      try {
        return await previewPng(router, "onion_preview", {
          ...(frame !== undefined ? { frame } : {}),
          previous: ONION_PREVIOUS,
          next: ONION_NEXT,
        });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    "pose_templates",
    {
      description:
        "Draw a stick-figure guide for idle, walk, run, or attack on a guides layer, at 16, 32, or 64. The guides layer stays out of exports. Adds frames when the cycle needs them. The guides are not finished art. " +
        RULES_CORE_NOTE,
      inputSchema: {
        cycle: z.enum(["idle", "walk", "run", "attack"]).describe("Which key poses to draw"),
        size: z.union([z.literal(16), z.literal(32), z.literal(64)]).describe("Canvas size the pose is built for"),
      },
    },
    async ({ cycle, size }) => {
      try {
        return jsonOk("none", await drawPoses(router, cycle, size));
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    "apply_timing_preset",
    {
      description:
        "Set frame durations from the animation rules and add a tag for idle, walk, run, attack, hit, jump, or death. Adds empty frames when the sprite has fewer than the preset. " +
        RULES_CORE_NOTE,
      inputSchema: {
        name: z.enum(["idle", "walk", "run", "attack", "hit", "jump", "death"]).describe("Cycle to time"),
      },
    },
    async ({ name }) => {
      try {
        const preset = timingPreset(name);
        const applied = await applyTiming(router, preset);
        return jsonOk(applied.mode, { preset, ...applied });
      } catch (err) {
        return toolError(err);
      }
    },
  );
}

async function drawPoses(router: Router, cycle: PoseCycle, size: PoseSize) {
  if (!POSE_SIZES.includes(size)) throw new Error("size must be 16, 32, or 64");
  const frames = poseGuides(cycle, size);
  const { result } = await router.call<Record<string, unknown>>("get_sprite_info", {});
  const width = numberField(result.width);
  const height = numberField(result.height);
  if (width !== size || height !== size) {
    throw new Error(`pose_templates for ${size}px needs a ${size}x${size} sprite (this one is ${width}x${height}).`);
  }
  const layers = Array.isArray(result.layers) ? result.layers : [];
  const hasGuides = layers.some((layer) => layer && typeof layer === "object" && (layer as { name?: string }).name === "guides");
  if (!hasGuides) {
    await router.call("add_layer", { name: "guides", role: "guide" }, { mutating: true, toolName: "pose_templates" });
  }
  let count = numberField(result.framesCount, 1);
  while (count < frames.length) {
    await router.call("add_frame", { copy: false }, { mutating: true, toolName: "pose_templates" });
    count += 1;
  }
  for (let index = 0; index < frames.length; index++) {
    const pixels = frames[index] ?? [];
    for (let start = 0; start < pixels.length; start += MAX_RASTER_PIXELS) {
      await router.call(
        "draw_pixels",
        { pixels: pixels.slice(start, start + MAX_RASTER_PIXELS), layer: "guides", frame: index + 1 },
        { mutating: true, toolName: "pose_templates" },
      );
    }
  }
  // Later draw calls default to the active layer, and guides are left out of exports.
  const artLayer = result.activeLayer;
  if (typeof artLayer === "string" && artLayer !== "guides") {
    await router.call("set_active_layer", { name: artLayer });
  }
  return { cycle, size, frames: frames.length, layer: "guides" };
}

async function applyTiming(router: Router, preset: TimingPreset) {
  const { mode, result } = await router.call<Record<string, unknown>>("get_sprite_info", {});
  let count = numberField(result.framesCount, 1);
  while (count < preset.frames) {
    await router.call("add_frame", { copy: false }, { mutating: true, toolName: "apply_timing_preset" });
    count += 1;
  }
  for (let frame = 1; frame <= preset.frames; frame++) {
    await router.call(
      "set_frame_duration",
      { frame, ms: preset.durations[frame - 1] },
      { mutating: true, toolName: "apply_timing_preset" },
    );
  }
  const tagged = asArray<Record<string, unknown>>(result.tags).some((tag) => tag.name === preset.tag);
  await router.call(
    tagged ? "set_tag" : "add_tag",
    { name: preset.tag, fromFrame: 1, toFrame: preset.frames, aniDir: preset.aniDir },
    { mutating: true, toolName: "apply_timing_preset" },
  );
  return { mode, frames: preset.frames, tag: preset.tag };
}
