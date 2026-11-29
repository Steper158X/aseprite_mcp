import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Router } from "../backend.ts";
import { LIGHTS, OUTLINES, parseBrief, readBrief, VIEWS, writeBrief } from "../brief.ts";
import { readFileBytes } from "../fs-utils.ts";
import { assertPathAllowed } from "../protocol.ts";
import { RULES_CORE_NOTE } from "../rules.ts";
import { jsonOk, toolError } from "./common.ts";

export function registerBriefTools(server: McpServer, router: Router): void {
  server.registerTool(
    "set_brief",
    {
      description:
        "Store a pixel brief on the sprite: size, palette, view, light direction, outline style, and subject. The brief is kept in the sprite's user data and is not drawn. " +
        RULES_CORE_NOTE,
      inputSchema: {
        width: z.number().int().min(1).max(4096).describe("Canvas width the brief asks for"),
        height: z.number().int().min(1).max(4096).describe("Canvas height the brief asks for"),
        palette: z.string().min(1).describe("Palette name or description, such as pico-8 or dusk-5"),
        view: z.enum(VIEWS).describe("Camera view"),
        light: z.enum(LIGHTS).describe("Light direction"),
        outline: z.enum(OUTLINES).describe("Outline style"),
        subject: z.string().min(1).describe("What the sprite is"),
      },
    },
    async (input) => {
      try {
        const brief = parseBrief(input);
        const { result } = await router.call<Record<string, unknown>>("get_sprite_data", {});
        const data = writeBrief(typeof result.data === "string" ? result.data : "", brief);
        const saved = await router.call<Record<string, unknown>>(
          "set_sprite_data",
          { data },
          { mutating: true },
        );
        return jsonOk(saved.mode as "live" | "headless", { brief });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    "get_brief",
    {
      description: `Read the pixel brief stored on the active sprite. Returns brief: null when none has been set. ${RULES_CORE_NOTE}`,
      inputSchema: {},
    },
    async () => {
      try {
        const { mode, result } = await router.call<Record<string, unknown>>("get_sprite_data", {});
        const brief = readBrief(typeof result.data === "string" ? result.data : "");
        return jsonOk(mode, { brief });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    "add_reference_layer",
    {
      description:
        "Import an image as a locked, low-opacity reference layer. It stays visible while you draw and is hidden when the sprite is exported. It is never the art layer. " +
        RULES_CORE_NOTE,
      inputSchema: {
        path: z.string().min(1).describe("Image file to import"),
        name: z.string().min(1).optional().describe("Layer name (default reference)"),
        opacity: z.number().int().min(1).max(255).optional().describe("Layer opacity 1-255 (default 64)"),
      },
    },
    async ({ path, name, opacity }) => {
      try {
        const allowed = assertPathAllowed(path);
        return await jsonFrom(router, "add_reference_layer", {
          path: allowed,
          ...(name ? { name } : {}),
          ...(opacity !== undefined ? { opacity } : {}),
        });
      } catch (err) {
        return toolError(err);
      }
    },
  );

  server.registerTool(
    "compare_reference",
    {
      description:
        "Return one screenshot with the art on the left and the reference layer on the right. The art side hides the reference. The sprite is not modified. " +
        RULES_CORE_NOTE,
      inputSchema: {
        frame: z.number().int().min(1).optional().describe("1-based frame (defaults to the active frame)"),
      },
    },
    async ({ frame }) => {
      const dir = mkdtempSync(join(tmpdir(), "aseprite-mcp-compare-"));
      const outPath = join(dir, "compare.png");
      try {
        const { mode, result } = await router.call<Record<string, unknown>>("compare_reference", {
          outPath,
          ...(frame !== undefined ? { frame } : {}),
        });
        const png = await readFileBytes(outPath);
        return {
          content: [
            { type: "image" as const, data: Buffer.from(png).toString("base64"), mimeType: "image/png" },
            {
              type: "text" as const,
              text: JSON.stringify({
                mode,
                width: result.width,
                height: result.height,
                frame: result.frame,
              }),
            },
          ],
        };
      } catch (err) {
        return toolError(err);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  );
}

async function jsonFrom(
  router: Router,
  method: string,
  params: Record<string, unknown>,
) {
  const { mode, result } = await router.call<Record<string, unknown>>(method, params, { mutating: true });
  return jsonOk(mode, result);
}
