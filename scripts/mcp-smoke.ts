import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { resolve } from "node:path";

const GROUPED_TOOLS = ["draw", "layer", "frame", "sprite", "cel", "palette"];

/** Old per-action names. They stay callable, and are listed only with ASEPRITE_MCP_LIST_OLD_NAMES=1. */
const EXPECTED_TOOLS = [
  ...GROUPED_TOOLS,
  "get_status",
  "ping",
  "get_sprite_info",
  "list_sprites",
  "set_active_sprite",
  "new_sprite",
  "open_sprite",
  "save_sprite",
  "draw_pixels",
  "draw_pixel_art",
  "draw_line",
  "draw_rect",
  "draw_ellipse",
  "fill_area",
  "clear",
  "set_colors",
  "undo",
  "redo",
  "add_layer",
  "delete_layer",
  "set_active_layer",
  "set_layer_props",
  "add_frame",
  "delete_frame",
  "set_active_frame",
  "set_frame_duration",
  "get_palette",
  "set_palette",
  "get_screenshot",
  "get_pixels",
  "add_tag",
  "set_tag",
  "delete_tag",
  "resize_sprite",
  "crop_sprite",
  "flip_sprite",
  "rotate_sprite",
  "export_spritesheet",
  "move_layer",
  "duplicate_layer",
  "set_selection",
  "get_selection",
  "get_cel",
  "set_cel_props",
  "link_cels",
  "unlink_cel",
  "set_palette_color",
];

function extractText(result: { content: Array<{ type: string; text?: string }> }): string {
  return result.content
    .filter((c) => c.type === "text" && typeof c.text === "string")
    .map((c) => c.text)
    .join("\n");
}

async function main(): Promise<void> {
  const repoRoot = resolve(import.meta.dir, "..");
  const entry = resolve(repoRoot, "src", "cli-main.ts");

  const childEnv: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (typeof v === "string") childEnv[k] = v;
  }

  childEnv.ASEPRITE_MCP_LIST_OLD_NAMES = "1";

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["run", entry, "serve"],
    cwd: repoRoot,
    env: childEnv,
    stderr: "pipe",
  });

  const client = new Client({
    name: "aseprite-mcp-smoke",
    version: "0.1.0",
  });

  await client.connect(transport);

  try {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name);
    console.log(`Listed ${names.length} tools: ${names.join(", ")}`);

    for (const expected of EXPECTED_TOOLS) {
      if (!names.includes(expected)) {
        throw new Error(`Missing expected MCP tool: ${expected}`);
      }
    }

    // Give live Aseprite up to ~3.5s to reconnect (minreconnectwait=1..3s)
    let status: Record<string, unknown> = {};
    for (let attempt = 0; attempt < 8; attempt++) {
      const res = await client.callTool({ name: "get_status", arguments: {} });
      const txt = extractText(res as { content: Array<{ type: string; text?: string }> });
      status = JSON.parse(txt) as Record<string, unknown>;
      if (status.connected === true) break;
      await Bun.sleep(500);
    }

    console.log("get_status:", JSON.stringify(status, null, 2));

    const port = Number(status.port ?? 7777);
    const previewPage = typeof status.previewUrl === "string" ? status.previewUrl : `http://127.0.0.1:${port}/`;
    const htmlRes = await fetch(previewPage);
    if (htmlRes.status !== 200) {
      throw new Error(`Expected 200 from GET preview, got ${htmlRes.status}`);
    }
    console.log(`GET ${previewPage} -> 200 OK`);

    if (status.activeBackend) {
      const spriteRes = await client.callTool({
        name: "new_sprite",
        arguments: { width: 16, height: 16 },
      });
      console.log(
        "new_sprite:",
        extractText(spriteRes as { content: Array<{ type: string; text?: string }> }),
      );

      const rectRes = await client.callTool({
        name: "draw_rect",
        arguments: { x: 2, y: 2, width: 12, height: 12, color: "#00ff88", filled: true },
      });
      console.log(
        "draw_rect:",
        extractText(rectRes as { content: Array<{ type: string; text?: string }> }),
      );

      const previewPng = new URL("/preview.png", previewPage);
      previewPng.search = new URL(previewPage).search;
      const previewRes = await fetch(previewPng);
      if (previewRes.status !== 200) {
        throw new Error(`Expected 200 from GET /preview.png, got ${previewRes.status}`);
      }
      const previewBytes = new Uint8Array(await previewRes.arrayBuffer());
      if (
        previewBytes[0] !== 0x89 ||
        previewBytes[1] !== 0x50 ||
        previewBytes[2] !== 0x4e ||
        previewBytes[3] !== 0x47
      ) {
        throw new Error("/preview.png missing PNG magic header");
      }
      console.log(`GET /preview.png verified (${previewBytes.length} bytes, valid PNG magic)`);

      const shotRes = (await client.callTool({
        name: "get_screenshot",
        arguments: {},
      })) as {
        isError?: boolean;
        content: Array<{ type: string; data?: string; mimeType?: string; text?: string }>;
      };

      if (shotRes.isError) {
        throw new Error(`get_screenshot failed: ${extractText(shotRes)}`);
      }
      const img = shotRes.content.find((c) => c.type === "image");
      if (!img?.data || img.mimeType !== "image/png") {
        throw new Error("get_screenshot did not return a PNG image content block");
      }
      const bytes = Buffer.from(img.data, "base64");
      if (bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) {
        throw new Error("get_screenshot image is missing PNG magic header");
      }
      console.log(`get_screenshot PNG verified (${bytes.length} bytes, valid PNG magic)`);
    } else {
      console.log("No live/headless backend active; skipping live draw_rect + get_screenshot.");
    }
  } finally {
    await client.close();
  }
}

await main();
