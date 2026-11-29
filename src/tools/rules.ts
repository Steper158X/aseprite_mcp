import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { listRules, readRule } from "../rules.ts";

export function registerRuleDocs(server: McpServer): void {
  const names = listRules();
  for (const name of names) {
    const uri = `rules://${name}`;
    server.registerResource(
      name,
      uri,
      {
        title: name,
        description: `Pixel-art notes loaded from docs/rules/${name}.md.`,
        mimeType: "text/markdown",
      },
      async () => ({
        contents: [{ uri, mimeType: "text/markdown", text: readRule(name) }],
      }),
    );
  }

  server.registerPrompt(
    "pixel-art-workflow",
    {
      title: "Pixel art workflow",
      description: "Load the pixel-art workflow notes from docs/rules/pixel-art-workflow.md.",
    },
    async () => ({
      messages: [
        {
          role: "user",
          content: { type: "text", text: readRule("pixel-art-workflow") },
        },
      ],
    }),
  );
}
