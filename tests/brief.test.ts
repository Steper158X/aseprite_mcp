import { describe, expect, test } from "bun:test";
import { parseBrief, readBrief, writeBrief } from "../src/brief.ts";

const spec = {
  width: 32,
  height: 32,
  palette: "dusk-5",
  view: "side" as const,
  light: "top-left" as const,
  outline: "selective" as const,
  subject: "orange cat",
};

describe("pixel brief", () => {
  test("round-trips a brief and keeps other sprite data", () => {
    const stored = writeBrief('{"note":"keep"}', spec);
    expect(JSON.parse(stored).note).toBe("keep");
    expect(readBrief(stored)).toEqual(spec);
  });

  test("wraps a non-json note instead of dropping it", () => {
    const stored = writeBrief("a handwritten note", spec);
    const parsed = JSON.parse(stored) as { previousData: string };
    expect(parsed.previousData).toBe("a handwritten note");
    expect(readBrief(stored)?.subject).toBe("orange cat");
  });

  test("rejects a brief that is missing its subject", () => {
    expect(() => parseBrief({ ...spec, subject: "  " })).toThrow(/subject/);
    expect(readBrief("")).toBeNull();
    expect(readBrief("not json")).toBeNull();
  });
});
