import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Router } from "../backend.ts";
import { PARTICLE_EFFECTS, simulateParticles, type ParticlePixel } from "../particles.ts";
import { asArray } from "../protocol.ts";
import { MAX_RASTER_PIXELS } from "../raster.ts";
import { RULES_CORE_NOTE } from "../rules.ts";
import { jsonOk, toolError } from "./common.ts";
import { guardColors } from "./palette-guard.ts";

const SCENE_LAYER_NAMES = ["bg-far", "bg-mid", "fg", "fx"] as const;

function numberField(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
}

async function paletteOf(router: Router): Promise<string[]> {
  const { result } = await router.call<Record<string, unknown>>("get_palette", {});
  return asArray<string>(result.colors);
}

async function drawChunked(
  router: Router,
  pixels: ParticlePixel[],
  layer: string,
  frame: number,
): Promise<void> {
  for (let start = 0; start < pixels.length; start += MAX_RASTER_PIXELS) {
    const chunk = pixels.slice(start, start + MAX_RASTER_PIXELS);
    const colors = await guardColors(
      router,
      chunk.map((pixel) => pixel.color),
    );
    const locked = chunk.map((pixel, index) => ({ ...pixel, color: colors[index] ?? pixel.color }));
    await router.call(
      "draw_pixels",
      { pixels: locked, layer, frame },
      { mutating: true, toolName: "generate_particles" },
    );
  }
}

export function registerSceneTools(server: McpServer, router: Router): void {
  server.registerTool(
    "scene_layers",
    {
      description:
        "Create a stack of named layers in one call, back to front, so the last name sits on top. " +
        `The default stack is ${SCENE_LAYER_NAMES.join(", ")}. Each new layer is its own undo step. ${RULES_CORE_NOTE} See rules://landscape.`,
      inputSchema: {
        names: z
          .array(z.string().min(1).max(64))
          .min(1)
          .max(16)
          .optional()
          .describe("Layer names from back to front. Defaults to bg-far, bg-mid, fg, fx."),
      },
    },
    async ({ names }) => {
      try {
        const stack = names ?? [...SCENE_LAYER_NAMES];
        const created: string[] = [];
        for (const name of stack) {
          const { result } = await router.call<Record<string, unknown>>(
            "add_layer",
            { name },
            { mutating: true, toolName: "scene_layers" },
          );
          created.push(typeof result.name === "string" ? result.name : name);
        }
        const { mode } = await router.call("get_sprite_info", {});
        return jsonOk(mode, { layers: created });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    "generate_particles",
    {
      description:
        "Paint a looping particle effect on new layers. Presets: rain, snow, leaves, fire, smoke, sparks, fireflies, dust. " +
        "Or pass a glyph of pixels whose colorIndex reads the sprite palette. " +
        "Near depth is larger, faster, and lighter; far depth is smaller, slower, and darker. " +
        "Each frame is a new empty frame when the sprite has fewer frames than requested, and each depth can have its own layer. " +
        "Motion wraps at the canvas edges and is quantized so the last frame lands on the first. " +
        "Pixels stay fully opaque unless allowSemiTransparent is set. The simulation is deterministic for a seed. " +
        `${RULES_CORE_NOTE} See rules://effects.`,
      inputSchema: {
        effect: z
          .enum(PARTICLE_EFFECTS)
          .optional()
          .describe("Built-in particle look. Omit when passing a custom glyph."),
        glyph: z
          .array(
            z.object({
              x: z.number().int().min(0).max(16).describe("Glyph-local X"),
              y: z.number().int().min(0).max(16).describe("Glyph-local Y"),
              colorIndex: z.number().int().min(0).describe("Index into the sprite palette"),
            }),
          )
          .min(1)
          .max(64)
          .optional()
          .describe("Custom particle pixels. Replaces the preset shape and uses palette indices for color."),
        count: z.number().int().min(1).max(400).optional().describe("Total particles, split across depths (default 24)"),
        depthLayers: z
          .number()
          .int()
          .min(1)
          .max(4)
          .optional()
          .describe("Depth layers. Far is smaller and slower; near is larger and faster (default 2)."),
        layerPerDepth: z
          .boolean()
          .optional()
          .describe("Put each depth on its own layer. Default true when there is more than one depth."),
        layer: z.string().min(1).max(64).optional().describe("Layer name prefix (default fx)"),
        angle: z
          .number()
          .optional()
          .describe("Travel direction in degrees. 0 is east, 90 is down. Overrides the preset."),
        speed: z.number().min(0).max(64).optional().describe("Pixels per frame before the loop snap. Overrides the preset."),
        wind: z.number().min(-32).max(32).optional().describe("Extra horizontal pixels per frame."),
        gravity: z.number().min(-32).max(32).optional().describe("Extra downward pixels per frame."),
        spawn: z
          .object({
            x: z.number().int(),
            y: z.number().int(),
            width: z.number().int().min(1),
            height: z.number().int().min(1),
          })
          .optional()
          .describe("Rectangle particles start in. Defaults to the whole sprite."),
        frames: z.number().int().min(2).max(32).optional().describe("How many frames the loop uses (default 8)"),
        durationMs: z.number().int().min(1).max(60000).optional().describe("Duration of each effect frame in ms (default 80)"),
        seed: z.number().int().optional().describe("Same seed paints the same particles (default 1)"),
        allowSemiTransparent: z
          .boolean()
          .optional()
          .describe("Keep palette alpha below 255. Default false forces every particle pixel to opaque."),
      },
    },
    async (args) => {
      try {
        const { mode, result } = await router.call<Record<string, unknown>>("get_sprite_info", {});
        const width = numberField(result.width);
        const height = numberField(result.height);
        const frames = args.frames ?? 8;
        const depthLayers = args.depthLayers ?? 2;
        const palette = await paletteOf(router);
        const sim = simulateParticles({
          width,
          height,
          frames,
          count: args.count ?? 24,
          seed: args.seed ?? 1,
          palette,
          depthLayers,
          effect: args.effect,
          glyph: args.glyph,
          angle: args.angle,
          speed: args.speed,
          wind: args.wind,
          gravity: args.gravity,
          spawn: args.spawn,
          allowSemiTransparent: args.allowSemiTransparent,
          layer: args.layer,
        });
        const split = args.layerPerDepth ?? depthLayers > 1;
        const prefix = args.layer?.trim() || "fx";
        const layerNames = split ? sim.layerNames : [prefix];
        for (const name of layerNames) {
          await router.call("add_layer", { name }, { mutating: true, toolName: "generate_particles" });
        }

        let have = numberField(result.framesCount, 1);
        while (have < frames) {
          const added = await router.call<Record<string, unknown>>(
            "add_frame",
            { after: have, copy: false },
            { mutating: true, toolName: "generate_particles" },
          );
          have = numberField(added.result.framesCount, have + 1);
        }
        const durationMs = args.durationMs ?? 80;
        for (let frame = 1; frame <= frames; frame++) {
          await router.call(
            "set_frame_duration",
            { frame, ms: durationMs },
            { mutating: true, toolName: "generate_particles" },
          );
        }

        for (const frame of sim.frames) {
          if (split) {
            for (const layer of frame.layers) {
              if (layer.pixels.length === 0) continue;
              await drawChunked(router, layer.pixels, layer.name, frame.frame);
            }
          } else {
            const pixels = frame.layers.flatMap((layer) => layer.pixels);
            if (pixels.length === 0) continue;
            await drawChunked(router, pixels, prefix, frame.frame);
          }
        }

        return jsonOk(mode, {
          layers: layerNames,
          frames,
          durationMs,
          particles: sim.tracks.length,
          seed: args.seed ?? 1,
          width,
          height,
        });
      } catch (err) {
        return toolError(err);
      }
    },
  );
}
