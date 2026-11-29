import { describe, expect, test } from "bun:test";
import { EVAL_BRIEFS } from "../scripts/evals/briefs.ts";
import { parseSummary, renderSummary } from "../scripts/evals/summary.ts";

describe("eval summaries", () => {
  test("the fixed briefs cover a character, a rainy scene, a 128px object, and a tile", () => {
    expect(EVAL_BRIEFS.map((brief) => brief.id)).toEqual([
      "character-32",
      "landscape-rain",
      "object-128",
      "tile-16",
    ]);
    expect(EVAL_BRIEFS.find((brief) => brief.id === "landscape-rain")?.particles).toBe("rain");
    expect(EVAL_BRIEFS.find((brief) => brief.id === "object-128")).toMatchObject({ width: 128, height: 128 });
  });

  test("a summary round-trips through the parser", () => {
    const markdown = renderSummary([
      { id: "character-32", ok: true, issues: 2, note: "saved" },
      { id: "tile-16", ok: false, note: "Aseprite was not available" },
    ]);
    expect(parseSummary(markdown)).toEqual([
      { id: "character-32", ok: true, issues: 2, note: "saved" },
      { id: "tile-16", ok: false, issues: undefined, note: "Aseprite was not available" },
    ]);
  });
});
