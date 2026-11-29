export type RubricId = "sprite" | "scene" | "hi-detail" | "effects";

export interface RubricCategory {
  id: string;
  name: string;
  weight: string;
  check: string;
}

export interface CritiquePacket {
  rubric: RubricId;
  categories: RubricCategory[];
  section: string;
  autoFail: string;
  ship: { minOverall: number; minCategory: number; maxRounds: number };
  caps: string[];
  scoreTemplate: string;
}

const SECTION_START: Record<RubricId, string> = {
  sprite: "## Categories",
  scene: "## Scene rubric",
  "hi-detail": "## Hi-detail rubric",
  effects: "## Effects rubric",
};

const SECTION_END: Record<RubricId, string | null> = {
  sprite: "## Score anchors",
  scene: "## Hi-detail rubric",
  "hi-detail": "## Effects rubric",
  effects: null,
};

export const SHIP_RULE = { minOverall: 7, minCategory: 5, maxRounds: 3 } as const;

function sliceFrom(markdown: string, start: string, end: string | null): string {
  const lines = markdown.split(/\r?\n/);
  const from = lines.findIndex((line) => line.startsWith(start));
  if (from < 0) throw new Error(`Critique rubric is missing ${start}`);
  let to = lines.length;
  if (end) {
    const found = lines.findIndex((line, index) => index > from && line.startsWith(end));
    if (found >= 0) to = found;
  }
  return lines.slice(from, to).join("\n").trim();
}

export function parseCategoryTable(section: string): RubricCategory[] {
  const categories: RubricCategory[] = [];
  for (const line of section.split(/\r?\n/)) {
    if (!line.startsWith("|")) continue;
    const cells = line
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim());
    if (cells.length < 4) continue;
    const id = cells[0] ?? "";
    if (id === "#" || id.startsWith("-")) continue;
    categories.push({
      id,
      name: cells[1] ?? "",
      weight: cells[2] ?? "",
      check: cells[3] ?? "",
    });
  }
  return categories;
}

export function chooseRubric(input: { width: number; height: number; rubric?: RubricId }): RubricId {
  if (input.rubric) return input.rubric;
  const longest = Math.max(input.width, input.height);
  const shortest = Math.min(input.width, input.height);
  if (longest >= 128 && input.width > input.height * 1.2 && shortest >= 96) return "scene";
  if (longest >= 128) return "hi-detail";
  return "sprite";
}

export function critiquePacket(markdown: string, rubric: RubricId): CritiquePacket {
  const section = sliceFrom(markdown, SECTION_START[rubric], SECTION_END[rubric]);
  const categories = parseCategoryTable(section);
  if (categories.length === 0) throw new Error(`Critique rubric ${rubric} has no categories`);
  const sharedAutoFail = sliceFrom(markdown, "## Auto-fail", "## Categories");
  const extra = section
    .split(/\r?\n/)
    .filter((line) => /auto-fail/i.test(line) && !line.startsWith("#"))
    .join("\n");
  const autoFail = extra ? `${sharedAutoFail}\n${extra}` : sharedAutoFail;
  const codes = categories.map((category) => `${category.id}=_`).join(" ");
  return {
    rubric,
    categories,
    section,
    autoFail,
    ship: { ...SHIP_RULE },
    caps: [
      "An auto-fail caps the overall score at 3.",
      "Any category at 3 or below caps the overall score at 5.",
    ],
    scoreTemplate: [
      `RUBRIC: ${rubric}`,
      "AUTO-FAIL: none | <list>",
      `SCORES: ${codes}  OVERALL=_/10`,
      "TOP FIXES (max 3, highest impact first):",
      "1. [category] <problem> at <coords/frame> -> <concrete fix>",
      "VERDICT: DONE | REVISE | STOP",
    ].join("\n"),
  };
}

export function verdict(scores: { overall: number; categories: number[]; autoFail: boolean; round: number }): "DONE" | "REVISE" | "STOP" {
  if (scores.round >= SHIP_RULE.maxRounds && !passes(scores)) return "STOP";
  return passes(scores) ? "DONE" : "REVISE";
}

function passes(scores: { overall: number; categories: number[]; autoFail: boolean }): boolean {
  if (scores.autoFail) return false;
  if (scores.overall < SHIP_RULE.minOverall) return false;
  return scores.categories.every((score) => score >= SHIP_RULE.minCategory);
}
