import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { packageRoot } from "./paths.ts";

const RULE_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Served as rules://<name>. sources.md is a maintainer reading list and is not included. */
export const SERVED_RULES = [
  "animation",
  "core",
  "critique",
  "effects",
  "hi-detail",
  "landscape",
  "workflow",
] as const;

export type ServedRule = (typeof SERVED_RULES)[number];

export const RULES_CORE_NOTE = "Follow rules://core.";

export const CRITIQUE_PREAMBLE = [
  "You are a separate reviewer. Do not draw in this pass.",
  "Score every category from 1 to 10 and cite a coordinate or a frame for each fault.",
  "Ship only when the overall score is at least 7, no category is under 5, and nothing auto-fails.",
  "Stop after 3 fix rounds.",
].join(" ");

export const RULE_PROMPTS: {
  name: string;
  rule: ServedRule;
  title: string;
  description: string;
  preamble?: string;
}[] = [
  {
    name: "pixel-art-core",
    rule: "core",
    title: "Pixel art core",
    description: "Load the pixel-art rules from rules://core.",
  },
  {
    name: "pixel-art-workflow",
    rule: "workflow",
    title: "Pixel art workflow",
    description: "Load the draw-and-revise workflow from rules://workflow.",
  },
  {
    name: "pixel-art-animation",
    rule: "animation",
    title: "Pixel art animation",
    description: "Load the animation rules from rules://animation.",
  },
  {
    name: "pixel-art-critique",
    rule: "critique",
    title: "Pixel art critique",
    description:
      "Reviewer prompt. Score each category from 1 to 10 with coordinates. Ship at an overall of at least 7 with no category under 5. Stop after 3 fix rounds. Loads rules://critique.",
    preamble: CRITIQUE_PREAMBLE,
  },
  {
    name: "pixel-art-landscape",
    rule: "landscape",
    title: "Pixel art landscape",
    description: "Load the landscape and scene rules from rules://landscape.",
  },
  {
    name: "pixel-art-hi-detail",
    rule: "hi-detail",
    title: "Pixel art hi-detail",
    description: "Load the large-canvas rules from rules://hi-detail.",
  },
  {
    name: "pixel-art-effects",
    rule: "effects",
    title: "Pixel art effects",
    description: "Load the particle-effect rules from rules://effects.",
  },
];

export function rulesDir(): string {
  return join(packageRoot(), "docs", "rules");
}

export function listRules(): string[] {
  const served = new Set<string>(SERVED_RULES);
  let files: string[];
  try {
    files = readdirSync(rulesDir());
  } catch {
    return [];
  }
  return files
    .filter((file) => file.endsWith(".md"))
    .map((file) => file.slice(0, -3))
    .filter((name) => served.has(name))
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

export function promptBody(name: string): string {
  const prompt = RULE_PROMPTS.find((item) => item.name === name);
  if (!prompt) throw new Error(`Unknown prompt "${name}"`);
  const body = readRule(prompt.rule);
  return prompt.preamble ? `${prompt.preamble}\n\n${body}` : body;
}
