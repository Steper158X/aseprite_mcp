import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { listRules, promptBody, readRule, RULE_PROMPTS } from "../rules.ts";

export function registerRuleDocs(server: McpServer): void {
  for (const name of listRules()) {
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

  for (const prompt of RULE_PROMPTS) {
    server.registerPrompt(
      prompt.name,
      { title: prompt.title, description: prompt.description },
      async () => ({
        messages: [
          {
            role: "user",
            content: { type: "text", text: promptBody(prompt.name) },
          },
        ],
      }),
    );
  }
}
