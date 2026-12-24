import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { pluginRoot } from "./paths.ts";

export function extensionsBaseDir(): string {
  if (process.platform === "win32") {
    const appData = process.env.APPDATA;
    if (appData) {
      return join(appData, "Aseprite", "extensions");
    }
  }

  const home = process.env.HOME ?? homedir();
  if (process.platform === "darwin") {
    return join(home, "Library", "Application Support", "Aseprite", "extensions");
  }
  return join(home, ".config", "aseprite", "extensions");
}

export function installPlugin(
  sourceDir = pluginRoot(),
  targetDir = join(extensionsBaseDir(), "aseprite-mcp-bridge"),
): string {
  if (!existsSync(sourceDir)) {
    throw new Error(`Plugin source directory not found: ${sourceDir}`);
  }

  const prefPath = join(targetDir, "__pref.lua");
  const savedPref = existsSync(prefPath) ? readFileSync(prefPath) : null;

  mkdirSync(dirname(targetDir), { recursive: true });
  rmSync(targetDir, { recursive: true, force: true });
  cpSync(sourceDir, targetDir, {
    recursive: true,
    filter: (source) => !source.replace(/\\/g, "/").endsWith("/bridge.local.json"),
  });
  if (savedPref) {
    writeFileSync(prefPath, savedPref);
  }
  return targetDir;
}

function pluginVersion(dir: string): string | null {
  try {
    const { version } = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as { version?: unknown };
    return typeof version === "string" ? version : null;
  } catch {
    return null;
  }
}

/**
 * npx replaces the server on its own, but nothing else replaces the extension it talks to.
 * Upgrade an installed older copy. Never install one that is missing, and never downgrade.
 */
export function upgradeInstalledPlugin(
  sourceDir = pluginRoot(),
  targetDir = join(extensionsBaseDir(), "aseprite-mcp-bridge"),
): { from: string; to: string } | null {
  const from = pluginVersion(targetDir);
  const to = pluginVersion(sourceDir);
  if (!from || !to || lstatSync(targetDir).isSymbolicLink()) return null;
  if (from.localeCompare(to, undefined, { numeric: true }) >= 0) return null;
  installPlugin(sourceDir, targetDir);
  return { from, to };
}

export function runInstallPluginCli(): void {
  try {
    const targetDir = installPlugin();
    console.log(`Installed aseprite-mcp-bridge to: ${targetDir}`);
    console.log("Restart Aseprite (if currently open) to load the extension.");
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
