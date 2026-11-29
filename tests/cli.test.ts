import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { installPlugin } from "../src/plugin-install.ts";

const repoRoot = join(import.meta.dir, "..");

function runCli(args: string[], home: string) {
  return spawnSync("bun", ["src/cli-main.ts", ...args], {
    cwd: repoRoot,
    env: {
      ...process.env,
      HOME: home,
      USERPROFILE: home,
      APPDATA: join(home, "AppData", "Roaming"),
    },
    encoding: "utf8",
  });
}

describe("cli help", () => {
  test("install-plugin --help prints help and does not install", () => {
    const home = mkdtempSync(join(tmpdir(), "aseprite-cli-help-"));
    try {
      const result = runCli(["install-plugin", "--help"], home);
      expect(result.status).toBe(0);
      expect(result.stdout).toMatch(/Usage/);
      expect(existsSync(join(home, ".config", "aseprite", "extensions"))).toBe(false);
      expect(existsSync(join(home, "AppData", "Roaming", "Aseprite", "extensions"))).toBe(false);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  test("serve -h and package-plugin --help do not start work", () => {
    const home = mkdtempSync(join(tmpdir(), "aseprite-cli-help-"));
    try {
      const serve = runCli(["serve", "-h"], home);
      expect(serve.status).toBe(0);
      expect(serve.stdout).toMatch(/aseprite-mcp/);
      const packaged = runCli(["package-plugin", "--help"], home);
      expect(packaged.status).toBe(0);
      expect(packaged.stdout).toMatch(/Usage/);
      expect(packaged.stdout).not.toMatch(/Packaged extension/);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });
});

describe("installPlugin", () => {
  test("reinstall keeps __pref.lua", () => {
    const root = mkdtempSync(join(tmpdir(), "aseprite-install-"));
    const source = join(root, "source");
    const target = join(root, "ext", "aseprite-mcp-bridge");
    try {
      mkdirSync(source, { recursive: true });
      writeFileSync(join(source, "plugin.lua"), "-- new plugin\n");
      mkdirSync(target, { recursive: true });
      const pref = 'return { url = "ws://old" }\n';
      writeFileSync(join(target, "__pref.lua"), pref);
      writeFileSync(join(target, "plugin.lua"), "-- old plugin\n");

      installPlugin(source, target);

      expect(readFileSync(join(target, "__pref.lua"), "utf8")).toBe(pref);
      expect(readFileSync(join(target, "plugin.lua"), "utf8")).toBe("-- new plugin\n");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
