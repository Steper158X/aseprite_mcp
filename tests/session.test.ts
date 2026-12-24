import { afterEach, describe, expect, test } from "bun:test";
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, parse } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { pruneOldSessions } from "../src/backend.ts";
import { HeadlessBackend } from "../src/headless.ts";
import { SERVER_VERSION } from "../src/instructions.ts";
import { upgradeInstalledPlugin } from "../src/plugin-install.ts";
import { assertPathAllowed, getFsRoot } from "../src/protocol.ts";

const root = join(import.meta.dir, "..");
const dirs: string[] = [];
const children: ChildProcess[] = [];

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "aseprite-mcp-session-"));
  dirs.push(dir);
  return dir;
}

function serverEnv(extra: Record<string, string> = {}): Record<string, string> {
  const dir = tempDir();
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) if (typeof value === "string") env[key] = value;
  return {
    ...env,
    APPDATA: dir,
    HOME: dir,
    ASEPRITE_MCP_CONFIG_DIR: join(dir, "config"),
    ASEPRITE_MCP_PORT: String(20000 + Math.floor(Math.random() * 20000)),
    ASEPRITE_PATH: "",
    ...extra,
  };
}

afterEach(() => {
  for (const child of children.splice(0)) child.kill();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("server process", () => {
  test("exits when the client closes its end, so the port is free for the next session", async () => {
    const child = spawn(process.execPath, ["run", join(root, "src", "cli-main.ts")], {
      env: serverEnv(),
      stdio: ["pipe", "ignore", "pipe"],
    });
    children.push(child);
    await new Promise<void>((resolve) => {
      child.stderr?.on("data", (chunk) => String(chunk).includes("MCP server ready") && resolve());
    });
    const exited = new Promise<number | null>((resolve) => child.once("exit", resolve));
    child.stdin?.end();
    expect(await Promise.race([exited, Bun.sleep(5000).then(() => "still running")])).toBe(0);
  }, 20_000);

  test("lists each action once, sends instructions, and still answers old names", async () => {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: ["run", join(root, "src", "cli-main.ts")],
      env: serverEnv({ ASEPRITE_PATH: join(root, "no-such-aseprite.exe") }),
      stderr: "ignore",
    });
    const client = new Client({ name: "session-test", version: "0.0.0" });
    await client.connect(transport);
    try {
      expect(client.getInstructions()).toContain("get_screenshot");
      const { tools } = await client.listTools();
      const names = tools.map((tool) => tool.name);
      expect(names).toContain("draw");
      expect(names).not.toContain("draw_rect");
      expect(tools.filter((tool) => /alias/i.test(tool.description ?? ""))).toEqual([]);

      const call = async (name: string, args: Record<string, unknown>) => {
        const result = await client.callTool({ name, arguments: args });
        return { isError: result.isError, text: JSON.stringify(result.content) };
      };
      const rect = { x: 0, y: 0, width: 1, height: 1, color: "#ff0000" };
      const old = await call("draw_rect", rect);
      expect(old.isError).toBe(true);
      expect(old.text).toContain("no-such-aseprite.exe");
      expect(old.text).toContain("does not exist");

      const typo = await call("draw", { action: "rect", ...rect, fill: true });
      expect(typo.isError).toBe(true);
      expect(typo.text).toContain("does not take fill");
      const missing = await call("draw", { action: "rect", x: 0 });
      expect(missing.text).toContain("width: expected number");
    } finally {
      await client.close();
    }
  }, 20_000);
});

function typesOf(schema: unknown): Array<string | undefined> {
  const { type, anyOf } = (schema ?? {}) as { type?: string; anyOf?: unknown[] };
  return anyOf ? anyOf.flatMap(typesOf) : [type];
}

describe("grouped tools", () => {
  test("advertise every argument with the type the old name takes, arrays included", async () => {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: ["run", join(root, "src", "cli-main.ts")],
      env: serverEnv({ ASEPRITE_MCP_LIST_OLD_NAMES: "1", ASEPRITE_MODE: "headless" }),
      stderr: "ignore",
    });
    const client = new Client({ name: "session-test", version: "0.0.0" });
    await client.connect(transport);
    try {
      const { tools } = await client.listTools();
      const wrong: string[] = [];
      let compared = 0;
      for (const alias of tools) {
        const noun = /^Deprecated alias of `(\w+)`/.exec(alias.description ?? "")?.[1];
        if (!noun) continue;
        const grouped = tools.find((tool) => tool.name === noun)?.inputSchema.properties ?? {};
        for (const [key, field] of Object.entries(alias.inputSchema.properties ?? {})) {
          const offered = typesOf(grouped[key]);
          if (!typesOf(field).every((type) => offered.includes(type))) wrong.push(`${alias.name}.${key}`);
          compared++;
        }
      }
      expect(compared).toBeGreaterThan(100);
      expect(wrong).toEqual([]);

      const drawn = await client.callTool({
        name: "draw",
        arguments: { action: "pixels", pixels: [{ x: 0, y: 0, color: "#ff0000" }] },
      });
      expect(JSON.stringify(drawn.content)).toContain("ASEPRITE_PATH");
    } finally {
      await client.close();
    }
  }, 20_000);
});

describe("files", () => {
  test("a system start folder falls back to a folder the user owns", () => {
    const fallback = join(homedir(), "aseprite-mcp");
    expect(getFsRoot("", parse(process.cwd()).root)).toBe(fallback);
    if (process.platform === "win32") {
      expect(getFsRoot("", join(process.env.SystemRoot ?? "C:\\Windows", "System32"))).toBe(fallback);
    }
    expect(getFsRoot("", root)).toBe(root);
  });

  test("relative paths start in the allowed folder", () => {
    const dir = tempDir();
    expect(existsSync(join(dir, "art"))).toBe(false);
    expect(assertPathAllowed("cat.png", dir).endsWith("cat.png")).toBe(true);
    expect(() => assertPathAllowed("../cat.png", dir)).toThrow(/outside the allowed folder/);
  });

  test("two server processes do not share a headless document", () => {
    const script = `import { HeadlessBackend } from ${JSON.stringify(join(root, "src", "headless.ts"))}; console.log(new HeadlessBackend().getDocPath());`;
    const run = () => spawnSync(process.execPath, ["-e", script], { encoding: "utf8", env: serverEnv() }).stdout.trim();
    const first = run();
    expect(first).toContain("current.aseprite");
    expect(run()).not.toBe(first);
  });

  test("old session folders are pruned and recent ones are kept", () => {
    const base = tempDir();
    for (const name of ["session-old", "session-new", "other"]) mkdirSync(join(base, name));
    const longAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
    for (const name of ["session-old", "other"]) utimesSync(join(base, name), longAgo, longAgo);
    pruneOldSessions(base);
    expect(["session-old", "session-new", "other"].map((name) => existsSync(join(base, name)))).toEqual([false, true, true]);
  });

  test("a folder is not accepted as the Aseprite program", () => {
    const backend = new HeadlessBackend({ asepritePath: root, workdir: tempDir() });
    expect(backend.isAvailable()).toBe(false);
    expect(backend.unavailableReason()).toContain("is a folder");
  });
});

describe("extension version", () => {
  test("server, package, and extension carry the same version", () => {
    const read = (...parts: string[]) => readFileSync(join(root, ...parts), "utf8");
    expect(JSON.parse(read("package.json")).version).toBe(SERVER_VERSION);
    expect(JSON.parse(read("aseprite-plugin", "package.json")).version).toBe(SERVER_VERSION);
    expect(read("aseprite-plugin", "plugin.lua")).toContain(`PLUGIN_VERSION = "${SERVER_VERSION}"`);
  });

  test("upgrades an older installed extension, and leaves newer or missing ones alone", () => {
    const source = tempDir();
    const target = join(tempDir(), "aseprite-mcp-bridge");
    const write = (dir: string, version: string) => {
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "package.json"), JSON.stringify({ version }));
    };
    const installed = () => JSON.parse(readFileSync(join(target, "package.json"), "utf8")).version;
    write(source, "0.2.10");
    expect(upgradeInstalledPlugin(source, target)).toBeNull();
    expect(existsSync(target)).toBe(false);

    write(target, "0.2.9");
    writeFileSync(join(target, "__pref.lua"), "kept");
    expect(upgradeInstalledPlugin(source, target)).toEqual({ from: "0.2.9", to: "0.2.10" });
    expect(installed()).toBe("0.2.10");
    expect(readFileSync(join(target, "__pref.lua"), "utf8")).toBe("kept");

    write(target, "0.3.0");
    expect(upgradeInstalledPlugin(source, target)).toBeNull();
    expect(installed()).toBe("0.3.0");
  });
});
