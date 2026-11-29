import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { EVAL_BRIEFS } from "./briefs.ts";
import { renderSummary, type EvalRow } from "./summary.ts";

const root = join(import.meta.dir, "..", "..");
const outDir = join(root, "artifacts", "evals");

function textOf(result: { content?: Array<{ type: string; text?: string }> }): string {
  return (result.content ?? [])
    .filter((part) => part.type === "text" && typeof part.text === "string")
    .map((part) => part.text)
    .join("\n");
}

async function runBrief(
  client: Client,
  brief: (typeof EVAL_BRIEFS)[number],
): Promise<EvalRow> {
  const dir = join(outDir, brief.id);
  mkdirSync(dir, { recursive: true });
  try {
    if (brief.template) {
      await client.callTool({
        name: "new_sprite_from_template",
        arguments: { template: brief.template, subject: brief.subject },
      });
    } else {
      await client.callTool({
        name: "new_sprite",
        arguments: { width: brief.width, height: brief.height },
      });
      await client.callTool({
        name: "set_brief",
        arguments: {
          width: brief.width,
          height: brief.height,
          palette: "dusk-5",
          view: "front",
          light: "top-left",
          outline: "selective",
          subject: brief.subject,
        },
      });
    }
    if (brief.particles) {
      await client.callTool({
        name: "generate_particles",
        arguments: { effect: brief.particles, frames: 4, count: 12 },
      });
    }
    const validated = await client.callTool({
      name: "validate_sprite",
      arguments: brief.rubric === "scene" ? { scene: true } : {},
    });
    const report = textOf(validated as { content?: Array<{ type: string; text?: string }> });
    writeFileSync(join(dir, "validate.json"), report);
    const saved = await client.callTool({
      name: "save_sprite",
      arguments: { path: join(dir, "sprite.png"), copyOnly: true },
    });
    writeFileSync(join(dir, "save.json"), textOf(saved as { content?: Array<{ type: string; text?: string }> }));
    let issues = 0;
    try {
      const parsed = JSON.parse(report) as { issues?: unknown[] };
      issues = Array.isArray(parsed.issues) ? parsed.issues.length : 0;
    } catch {
      issues = 0;
    }
    return { id: brief.id, ok: true, issues, note: "saved sprite.png and validate.json" };
  } catch (err) {
    const note = err instanceof Error ? err.message : String(err);
    writeFileSync(join(dir, "error.txt"), note);
    return { id: brief.id, ok: false, note };
  }
}

async function main(): Promise<void> {
  mkdirSync(outDir, { recursive: true });
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (typeof value === "string") env[key] = value;
  }
  env.ASEPRITE_MODE = env.ASEPRITE_MODE ?? "headless";
  env.ASEPRITE_MCP_PORT = String(21000 + Math.floor(Math.random() * 20000));
  env.ASEPRITE_MCP_RECONNECT_MS = "150";

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["run", join(root, "src", "cli-main.ts"), "serve"],
    cwd: root,
    env,
    stderr: "pipe",
  });
  const client = new Client({ name: "aseprite-mcp-evals", version: "0.0.0" });
  const rows: EvalRow[] = [];
  try {
    await client.connect(transport);
    for (const brief of EVAL_BRIEFS) rows.push(await runBrief(client, brief));
  } catch (err) {
    const note = err instanceof Error ? err.message : String(err);
    for (const brief of EVAL_BRIEFS) {
      if (!rows.some((row) => row.id === brief.id)) rows.push({ id: brief.id, ok: false, note });
    }
  } finally {
    await client.close().catch(() => undefined);
  }
  const summary = renderSummary(rows);
  writeFileSync(join(outDir, "summary.md"), summary);
  console.log(summary);
}

if (import.meta.main) {
  await main();
}
