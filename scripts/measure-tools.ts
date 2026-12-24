import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const repoRoot = resolve(import.meta.dir, "..");
const entry = resolve(repoRoot, "src", "cli-main.ts");
const env: Record<string, string> = {};
for (const [key, value] of Object.entries(process.env)) {
  if (typeof value === "string") env[key] = value;
}
env.ASEPRITE_MODE = "headless";
env.ASEPRITE_MCP_PORT = String(22000 + Math.floor(Math.random() * 20000));
env.ASEPRITE_MCP_RECONNECT_MS = "150";
// A random port must not be written into the installed extension.
env.APPDATA = env.HOME = mkdtempSync(join(tmpdir(), "aseprite-mcp-profile-"));

const transport = new StdioClientTransport({
  command: process.execPath,
  args: ["run", entry, "serve"],
  cwd: repoRoot,
  env,
  stderr: "pipe",
});
const client = new Client({ name: "aseprite-mcp-measure", version: "0.0.0" });
await client.connect(transport);
try {
  const listed = await client.listTools();
  const payload = JSON.stringify(listed);
  let descriptionBytes = 0;
  let schemaBytes = 0;
  const rows = listed.tools.map((tool) => {
    const description = tool.description ?? "";
    const schema = JSON.stringify(tool.inputSchema ?? {});
    descriptionBytes += description.length;
    schemaBytes += schema.length;
    return { name: tool.name, description: description.length, schema: schema.length };
  });
  rows.sort((a, b) => b.schema + b.description - (a.schema + a.description));
  console.log(
    JSON.stringify(
      {
        tools: listed.tools.length,
        listBytes: payload.length,
        descriptionBytes,
        schemaBytes,
        largest: rows.slice(0, 12),
      },
      null,
      2,
    ),
  );
} finally {
  await client.close();
}
