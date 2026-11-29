import { describe, expect, test } from "bun:test";
import { normalizeHex, toOklab } from "../src/color.ts";
import {
  simulateParticles,
  wobbleAt,
  wrapOffset,
  type ParticleTrack,
} from "../src/particles.ts";

const PALETTE = ["#1a1428", "#8d4e6a", "#f6d6a4"];

function mod(value: number, span: number): number {
  return ((value % span) + span) % span;
}

function anchorAt(track: ParticleTrack, width: number, height: number, frames: number, t: number) {
  return {
    x: mod(
      track.x0 + wrapOffset(track.cyclesX, width, frames, t) + wobbleAt(track.wobble, track.phase, frames, t),
      width,
    ),
    y: mod(track.y0 + wrapOffset(track.cyclesY, height, frames, t), height),
  };
}

describe("simulateParticles", () => {
  const input = {
    width: 32,
    height: 8,
    frames: 8,
    count: 5,
    seed: 4,
    effect: "snow" as const,
    palette: PALETTE,
    depthLayers: 2,
  };

  test("repeats for the same seed and changes for another", () => {
    const first = simulateParticles(input);
    const second = simulateParticles(input);
    expect(second.frames).toEqual(first.frames);
    expect(second.tracks.map((track) => track.anchors)).toEqual(first.tracks.map((track) => track.anchors));
    const other = simulateParticles({ ...input, seed: 9 });
    expect(other.frames).not.toEqual(first.frames);
  });

  test("returns every particle to its start, on the canvas, in the palette", () => {
    const sim = simulateParticles(input);
    const allowed = new Set(PALETTE.map((color) => normalizeHex(color)));
    expect(sim.tracks).toHaveLength(5);
    expect(sim.tracks.filter((track) => track.depth === 0)).toHaveLength(3);
    expect(sim.layerNames).toEqual(["fx-far", "fx-near"]);

    const far = sim.tracks.find((track) => track.depth === 0)!;
    const near = sim.tracks.find((track) => track.depth === 1)!;
    expect(near.size).toBeGreaterThan(far.size);
    expect(Math.abs(near.cyclesY)).toBeGreaterThan(Math.abs(far.cyclesY));
    expect(toOklab(far.color).L).toBeLessThanOrEqual(toOklab(near.color).L);

    for (const track of sim.tracks) {
      const start = track.anchors[0];
      if (!start) throw new Error("missing anchor");
      expect(anchorAt(track, input.width, input.height, input.frames, input.frames)).toEqual(start);
      for (let t = 0; t < input.frames; t++) {
        const anchor = track.anchors[t];
        if (!anchor) throw new Error("missing anchor");
        expect(anchorAt(track, input.width, input.height, input.frames, t)).toEqual(anchor);
      }
    }

    const farPixels = sim.frames[0]?.layers[0]?.pixels.length ?? 0;
    const nearPixels = sim.frames[0]?.layers[1]?.pixels.length ?? 0;
    expect(nearPixels).toBeGreaterThan(farPixels);

    for (const frame of sim.frames) {
      for (const layer of frame.layers) {
        for (const pixel of layer.pixels) {
          expect(pixel.x).toBeGreaterThanOrEqual(0);
          expect(pixel.x).toBeLessThan(input.width);
          expect(pixel.y).toBeGreaterThanOrEqual(0);
          expect(pixel.y).toBeLessThan(input.height);
          expect(pixel.color.endsWith("ff")).toBe(true);
          expect(allowed.has(pixel.color)).toBe(true);
        }
      }
    }
  });

  test("closes an upward effect the same way", () => {
    const sim = simulateParticles({ ...input, effect: "fire", seed: 2, count: 4 });
    for (const track of sim.tracks) {
      const start = track.anchors[0];
      if (!start) throw new Error("missing anchor");
      expect(anchorAt(track, input.width, input.height, input.frames, input.frames)).toEqual(start);
      expect(track.cyclesY).toBeLessThan(0);
    }
  });

  test("paints a custom glyph from a palette index and keeps alpha only when asked", () => {
    const glyph = [{ x: 0, y: 0, colorIndex: 1 }];
    const base = {
      width: 16,
      height: 16,
      frames: 4,
      count: 2,
      seed: 1,
      depthLayers: 1,
      glyph,
      palette: ["#111111", "#22aa4480"],
    };
    const opaque = simulateParticles(base);
    const soft = simulateParticles({ ...base, allowSemiTransparent: true });
    const opaqueColors = new Set(opaque.frames.flatMap((frame) => frame.layers.flatMap((layer) => layer.pixels.map((pixel) => pixel.color))));
    const softColors = new Set(soft.frames.flatMap((frame) => frame.layers.flatMap((layer) => layer.pixels.map((pixel) => pixel.color))));
    expect([...opaqueColors]).toEqual(["#22aa44ff"]);
    expect([...softColors]).toEqual(["#22aa4480"]);
  });
});
