import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";

const root = join(import.meta.dir, "..");

const RULES = [
  "rules://core",
  "rules://workflow",
  "rules://animation",
  "rules://critique",
  "rules://landscape",
  "rules://hi-detail",
  "rules://effects",
];

describe("published bundle", () => {
  test(
    "lists tools and rule resources from the built node bundle",
    async () => {
      const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
        dependencies?: Record<string, string>;
      };
      expect(pkg.dependencies ?? {}).toEqual({});

      const built = spawnSync("node", ["scripts/build.mjs"], {
        cwd: root,
        encoding: "utf8",
      });
      expect(built.status, built.stderr || built.stdout).toBe(0);

      const bin = readFileSync(join(root, "dist", "bin.js"), "utf8");
      expect(bin.startsWith("#!/usr/bin/env node\n")).toBe(true);
      expect(bin.includes('from "@modelcontextprotocol/sdk')).toBe(false);
      expect(bin.includes('from "ws"')).toBe(false);
      expect(bin.includes('from "zod"')).toBe(false);

      const configDir = mkdtempSync(join(tmpdir(), "aseprite-mcp-bundle-"));
      const env: Record<string, string> = {};
      for (const [key, value] of Object.entries(process.env)) {
        if (typeof value === "string") env[key] = value;
      }
      env.ASEPRITE_MCP_PORT = String(20000 + Math.floor(Math.random() * 20000));
      env.ASEPRITE_MCP_CONFIG_DIR = configDir;
      env.ASEPRITE_MODE = "headless";
      env.ASEPRITE_MCP_RECONNECT_MS = "150";
      delete env.ASEPRITE_MCP_ROOT;

      const transport = new StdioClientTransport({
        command: "node",
        args: [join(root, "dist", "bin.js"), "serve"],
        cwd: root,
        env,
        stderr: "pipe",
      });
      const client = new Client({ name: "bundle-stdio", version: "0.0.0" });
      await client.connect(transport);
      try {
        expect(client.getServerVersion()?.version).toBe("0.2.2");
        const { tools } = await client.listTools();
        const names = new Set(tools.map((tool) => tool.name));
        for (const name of [
          "get_screenshot",
          "get_ascii",
          "draw_ascii",
          "preview_tiled",
          "generate_particles",
          "scene_layers",
          "validate_sprite",
          "apply_palette_preset",
        ]) {
          expect(names.has(name)).toBe(true);
        }

        const { resources } = await client.listResources();
        const uris = resources.map((resource) => resource.uri);
        for (const uri of RULES) expect(uris).toContain(uri);
        expect(uris.some((uri) => uri.includes("sources"))).toBe(false);

        const body = await client.readResource({ uri: "rules://landscape" });
        const text = body.contents
          .map((part) => ("text" in part && typeof part.text === "string" ? part.text : ""))
          .join("\n");
        expect(text).toContain("preview_tiled");
        expect(text).toContain("(est.)");

        const plugin = await client.readResource({ uri: "rules://effects" });
        const effects = plugin.contents
          .map((part) => ("text" in part && typeof part.text === "string" ? part.text : ""))
          .join("\n");
        expect(effects).toContain("generate_particles");
      } finally {
        await client.close();
      }
    },
    60_000,
  );
});
