import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { packageRoot } from "./paths.ts";

const RULE_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function rulesDir(): string {
  return join(packageRoot(), "docs", "rules");
}

export function listRules(): string[] {
  let files: string[];
  try {
    files = readdirSync(rulesDir());
  } catch {
    return [];
  }
  return files
    .filter((file) => file.endsWith(".md"))
    .map((file) => file.slice(0, -3))
    .filter((name) => RULE_NAME.test(name))
    .sort();
}

export function readRule(name: string): string {
  if (!RULE_NAME.test(name)) {
    throw new Error(`Unknown rule "${name}"`);
  }
  try {
    return readFileSync(join(rulesDir(), `${name}.md`), "utf8");
  } catch {
    throw new Error(`Missing rule file docs/rules/${name}.md`);
  }
}
