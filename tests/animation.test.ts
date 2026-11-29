import { describe, expect, test } from "bun:test";
import { ONION_NEXT, ONION_PREVIOUS, poseGuides, timingPreset, tintChannel } from "../src/animation.ts";

describe("animation helpers", () => {
  test("timing presets use the good frame count and stay inside the written ranges", () => {
    expect(timingPreset("idle").durations.every((ms) => ms >= 150 && ms <= 250)).toBe(true);
    expect(timingPreset("walk").frames).toBe(6);
    expect(timingPreset("walk").durations.every((ms) => ms >= 100 && ms <= 150)).toBe(true);
    expect(timingPreset("run").durations.every((ms) => ms >= 70 && ms <= 100)).toBe(true);
    const attack = timingPreset("attack");
    const wind = attack.durations[0] ?? 0;
    const strike = attack.durations[1] ?? 0;
    const hold = attack.durations[2] ?? 0;
    expect(wind).toBeGreaterThanOrEqual(80);
    expect(strike).toBeLessThanOrEqual(60);
    expect(hold).toBeGreaterThan(strike);
    expect(timingPreset("idle").aniDir).toBe("pingpong");
  });

  test("pose guides stay on the canvas and change between walk frames", () => {
    for (const size of [16, 32, 64] as const) {
      for (const cycle of ["idle", "walk", "run", "attack"] as const) {
        for (const frame of poseGuides(cycle, size)) {
          expect(frame.length).toBeGreaterThan(0);
          for (const pixel of frame) {
            expect(pixel.x).toBeGreaterThanOrEqual(0);
            expect(pixel.y).toBeGreaterThanOrEqual(0);
            expect(pixel.x).toBeLessThan(size);
            expect(pixel.y).toBeLessThan(size);
          }
        }
      }
    }
    const walk = poseGuides("walk", 32);
    expect(walk.length).toBe(4);
    expect(walk[0]).not.toEqual(walk[2]);
    const run = poseGuides("run", 32);
    const lowest = (frame: { y: number }[]) => Math.max(...frame.map((pixel) => pixel.y));
    expect(lowest(run[1] ?? [])).toBeLessThan(lowest(run[0] ?? []));
  });

  test("onion tint mixes toward the ghost color", () => {
    expect(tintChannel(255, ONION_PREVIOUS.red, ONION_PREVIOUS.keep)).toBeLessThan(255);
    expect(tintChannel(0, ONION_NEXT.red, 0)).toBe(ONION_NEXT.red);
  });
});
