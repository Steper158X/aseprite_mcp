import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { describe, expect, test } from "bun:test";
import { z } from "zod";
import { aliasDescription, registerAction, registerNounTools } from "../src/tools/group.ts";

function textOf(result: { content?: Array<{ type: string; text?: string }> }): string {
  return (result.content ?? [])
    .filter((part) => part.type === "text" && typeof part.text === "string")
    .map((part) => part.text)
    .join("\n");
}

describe("grouped tools", () => {
  test("an alias and its noun action accept the same arguments", async () => {
    const server = new McpServer({ name: "group-test", version: "0.0.0" });
    const seen: string[] = [];
    registerAction(server, {
      noun: "sample",
      action: "add",
      name: "sample_add",
      shape: { name: z.string().min(1) },
      run: async ({ name }) => {
        seen.push(name);
        return { content: [{ type: "text", text: name }] };
      },
    });
    registerNounTools(server);

    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "group-test", version: "0.0.0" });
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
      const listed = await client.listTools();
      const alias = listed.tools.find((tool) => tool.name === "sample_add");
      const noun = listed.tools.find((tool) => tool.name === "sample");
      expect(alias?.description).toBe(aliasDescription("sample", "add"));
      expect(JSON.stringify(alias?.inputSchema).length).toBeLessThan(JSON.stringify(noun?.inputSchema).length);

      const viaAlias = await client.callTool({ name: "sample_add", arguments: { name: "hero" } });
      const viaNoun = await client.callTool({ name: "sample", arguments: { action: "add", name: "hero" } });
      const missing = await client.callTool({ name: "sample", arguments: { action: "add" } });
      expect(textOf(viaAlias as { content?: Array<{ type: string; text?: string }> })).toBe("hero");
      expect(textOf(viaNoun as { content?: Array<{ type: string; text?: string }> })).toBe("hero");
      expect(missing.isError).toBe(true);
      expect(seen).toEqual(["hero", "hero"]);
    } finally {
      await client.close();
      await server.close();
    }
  });
});
