import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import type { Router } from "../backend.ts";
import { chooseRubric, critiquePacket, type RubricId } from "../critique.ts";
import { lintSprite, type LintIssue, type SpriteFrame, type SpriteTag } from "../pixel-lint.ts";
import { asArray } from "../protocol.ts";
import { readRule, RULES_CORE_NOTE } from "../rules.ts";
import { readRegion } from "./pixel-art.ts";
import { toolError } from "./common.ts";

const MAX_REGION_PIXELS = 512 * 320;

function numberField(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
}

export function registerCritiqueTools(server: McpServer, router: Router): void {
  server.registerTool(
    "critique_sprite",
    {
      description:
        "Gather a 1x screenshot, a fit screenshot, validate_sprite issues, and the matching rubric from rules://critique. Returns a blank scoring sheet for a separate reviewer. A wide image of at least 128px uses the scene rubric, any other image of at least 128px uses hi-detail, and smaller images use the sprite rubric. Pass rubric to force one, including effects. " +
        `Ship at an overall of at least 7 with no category under 5, and stop after 3 rounds. ${RULES_CORE_NOTE}`,
      inputSchema: {
        rubric: z
          .enum(["sprite", "scene", "hi-detail", "effects"])
          .optional()
          .describe("Rubric to score with. Omit to choose from the canvas size."),
        frame: z.number().int().min(1).optional().describe("1-based frame to read and screenshot."),
        layer: z.string().min(1).optional().describe("Lint and screenshot this layer only."),
      },
    },
    async ({ rubric, frame, layer }) => {
      try {
        return await critiqueSprite(router, { rubric, frame, layer });
      } catch (err) {
        return toolError(err);
      }
    },
  );
}

async function critiqueSprite(
  router: Router,
  opts: { rubric?: RubricId; frame?: number; layer?: string },
): Promise<CallToolResult> {
  const { mode, result } = await router.call<Record<string, unknown>>("get_sprite_info", {});
  const width = numberField(result.width);
  const height = numberField(result.height);
  const chosen = chooseRubric({ width, height, rubric: opts.rubric });
  const packet = critiquePacket(readRule("critique"), chosen);
  const target = { layer: opts.layer, frame: opts.frame };

  let issues: LintIssue[] = [];
  let validateNote: string | undefined;
  if (width < 1 || height < 1 || width * height > MAX_REGION_PIXELS) {
    validateNote = `Sprite is ${width}x${height}. Validation needs a region of at most ${MAX_REGION_PIXELS} pixels.`;
  } else {
    const { result: paletteResult } = await router.call<Record<string, unknown>>("get_palette", {});
    const rows = await readRegion(router, { x: 0, y: 0, width, height }, target);
    const frames = asArray<Record<string, unknown>>(result.frames).map((frame) => ({
      frameNumber: numberField(frame.frameNumber),
      durationMs: numberField(frame.durationMs),
    })) satisfies SpriteFrame[];
    const tags = asArray<Record<string, unknown>>(result.tags).map((tag) => ({
      fromFrame: numberField(tag.fromFrame ?? tag.from),
      toFrame: numberField(tag.toFrame ?? tag.to),
    })) satisfies SpriteTag[];
    issues = lintSprite({
      rows,
      palette: asArray<string>(paletteResult.colors),
      frames,
      tags,
      tileable: chosen === "scene",
      scene: chosen === "scene" || chosen === "hi-detail",
    });
  }

  const content: CallToolResult["content"] = [];
  const shots: { label: string; width: number; height: number; scale: number }[] = [];
  for (const shot of [
    { label: "1x", scale: 1 as const, maxSize: Math.max(width, height, 1) },
    { label: "fit", scale: undefined, maxSize: 1024 },
  ]) {
    try {
      const rendered = await router.render({
        frame: opts.frame,
        layer: opts.layer,
        scale: shot.scale,
        maxSize: shot.maxSize,
      });
      content.push({
        type: "image",
        data: Buffer.from(rendered.png).toString("base64"),
        mimeType: "image/png",
      });
      shots.push({
        label: shot.label,
        width: rendered.width,
        height: rendered.height,
        scale: rendered.scale ?? shot.scale ?? 0,
      });
    } catch (err) {
      shots.push({
        label: shot.label,
        width: 0,
        height: 0,
        scale: 0,
      });
      validateNote = [validateNote, err instanceof Error ? err.message : String(err)].filter(Boolean).join(" ");
    }
  }

  content.push({
    type: "text",
    text: JSON.stringify(
      {
        mode,
        width,
        height,
        frame: opts.frame ?? numberField(result.activeFrame, 1),
        rubric: packet.rubric,
        categories: packet.categories,
        autoFail: packet.autoFail,
        ship: packet.ship,
        caps: packet.caps,
        scoreTemplate: packet.scoreTemplate,
        screenshots: shots,
        issues,
        ...(validateNote ? { note: validateNote } : {}),
      },
      null,
      2,
    ),
  });
  return { content };
}
