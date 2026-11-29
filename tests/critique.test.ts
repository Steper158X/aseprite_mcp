import { describe, expect, test } from "bun:test";
import { chooseRubric, critiquePacket, parseCategoryTable, verdict } from "../src/critique.ts";
import { promptBody, readRule } from "../src/rules.ts";

const markdown = readRule("critique");

describe("critique rubric", () => {
  test("reads each rubric's categories from the house rules", () => {
    const sprite = critiquePacket(markdown, "sprite");
    expect(sprite.categories.map((category) => category.id)).toEqual(["S", "P", "L", "Q", "C", "R", "A"]);
    expect(sprite.section).toContain("Silhouette");
    expect(sprite.autoFail).toContain("Semi-transparent");

    const scene = critiquePacket(markdown, "scene");
    expect(scene.categories.map((category) => category.id)).toEqual(["CO", "DE", "LI", "PA", "TX", "PR"]);
    expect(scene.section).toContain("Composition");

    const detail = critiquePacket(markdown, "hi-detail");
    expect(detail.categories.map((category) => category.id)).toContain("M");
    expect(detail.categories.map((category) => category.id)).toContain("F");

    const effects = critiquePacket(markdown, "effects");
    expect(effects.categories.map((category) => category.id)).toEqual(["MO", "LO", "DP", "SH", "CL", "TI"]);
    expect(effects.ship).toEqual({ minOverall: 7, minCategory: 5, maxRounds: 3 });
    expect(effects.scoreTemplate.startsWith("RUBRIC: effects")).toBe(true);
  });

  test("chooses a rubric from the canvas, and an explicit rubric wins", () => {
    expect(chooseRubric({ width: 32, height: 32 })).toBe("sprite");
    expect(chooseRubric({ width: 64, height: 48 })).toBe("sprite");
    expect(chooseRubric({ width: 128, height: 128 })).toBe("hi-detail");
    expect(chooseRubric({ width: 320, height: 180 })).toBe("scene");
    expect(chooseRubric({ width: 16, height: 16, rubric: "effects" })).toBe("effects");
  });

  test("ships only at the stated bar and stops on the third failed round", () => {
    expect(verdict({ overall: 7, categories: [7, 5, 8], autoFail: false, round: 1 })).toBe("DONE");
    expect(verdict({ overall: 8, categories: [8, 4], autoFail: false, round: 1 })).toBe("REVISE");
    expect(verdict({ overall: 9, categories: [9], autoFail: true, round: 1 })).toBe("REVISE");
    expect(verdict({ overall: 6, categories: [6], autoFail: false, round: 3 })).toBe("STOP");
    expect(verdict({ overall: 7, categories: [7], autoFail: false, round: 3 })).toBe("DONE");
  });

  test("ignores a table header", () => {
    expect(
      parseCategoryTable("| # | Name | Weight | Check |\n|---|---|---|---|\n| S | Shape | 20% | Reads |\n"),
    ).toEqual([{ id: "S", name: "Shape", weight: "20%", check: "Reads" }]);
  });

  test("the reviewer prompt states the ship rule before the rubric", () => {
    const body = promptBody("pixel-art-critique");
    expect(body.startsWith("You are a separate reviewer.")).toBe(true);
    expect(body).toContain("at least 7");
    expect(body).toContain("under 5");
    expect(body).toContain("3 fix rounds");
    expect(body).toContain("## Categories");
  });
});
