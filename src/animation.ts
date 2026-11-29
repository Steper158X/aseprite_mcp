import { rasterizeLine } from "./raster.ts";

export const POSE_SIZES = [16, 32, 64] as const;
export type PoseSize = (typeof POSE_SIZES)[number];
export type PoseCycle = "idle" | "walk" | "run" | "attack";

export interface TimingPreset {
  name: PoseCycle | "hit" | "jump" | "death";
  frames: number;
  durations: number[];
  tag: string;
  aniDir: "forward" | "pingpong";
}

/** Midpoints of the ranges in docs/rules/animation.md, using the "good" frame count. */
export const TIMING_PRESETS: readonly TimingPreset[] = [
  { name: "idle", frames: 4, durations: [200, 200, 200, 200], tag: "idle", aniDir: "pingpong" },
  { name: "walk", frames: 6, durations: [125, 125, 125, 125, 125, 125], tag: "walk", aniDir: "forward" },
  { name: "run", frames: 6, durations: [85, 85, 85, 85, 85, 85], tag: "run", aniDir: "forward" },
  { name: "attack", frames: 5, durations: [100, 50, 120, 90, 90], tag: "attack", aniDir: "forward" },
  { name: "hit", frames: 2, durations: [100, 70], tag: "hit", aniDir: "forward" },
  { name: "jump", frames: 5, durations: [70, 125, 125, 125, 70], tag: "jump", aniDir: "forward" },
  { name: "death", frames: 5, durations: [115, 115, 115, 115, 200], tag: "death", aniDir: "forward" },
];

export function timingPreset(name: TimingPreset["name"]): TimingPreset {
  const preset = TIMING_PRESETS.find((item) => item.name === name);
  if (!preset) throw new Error(`Unknown timing preset "${name}"`);
  return preset;
}

const BONE = "#2a2a2aff";

type Bone = readonly [readonly [number, number], readonly [number, number]];

function point(x: number, y: number, size: number): { x: number; y: number } {
  return {
    x: Math.max(0, Math.min(size - 1, Math.round((x / 100) * (size - 1)))),
    y: Math.max(0, Math.min(size - 1, Math.round((y / 100) * (size - 1)))),
  };
}

function bonesToPixels(bones: readonly Bone[], size: number): { x: number; y: number; color: string }[] {
  const seen = new Set<string>();
  const pixels: { x: number; y: number; color: string }[] = [];
  for (const [from, to] of bones) {
    const a = point(from[0], from[1], size);
    const b = point(to[0], to[1], size);
    for (const pixel of rasterizeLine(a.x, a.y, b.x, b.y, BONE)) {
      const key = `${pixel.x},${pixel.y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      pixels.push(pixel);
    }
  }
  return pixels;
}

function body(lean: number, arm: number, leftFoot: number, rightFoot: number, lift: number): Bone[] {
  const hipX = 50 + lean;
  const shoulderX = 48 + lean;
  return [
    [[50, 16], [50, 26]],
    [[42, 20], [58, 20]],
    [[shoulderX, 28], [hipX, 58]],
    [[shoulderX, 36], [shoulderX - 16, 36 + arm]],
    [[shoulderX, 36], [shoulderX + 18 + arm, 34]],
    [[hipX, 58], [hipX - 10 + leftFoot, 90 - lift]],
    [[hipX, 58], [hipX + 10 + rightFoot, 90 - lift]],
  ];
}

function framesFor(cycle: PoseCycle): Bone[][] {
  if (cycle === "idle") return [body(0, 16, 0, 0, 0)];
  if (cycle === "walk") {
    return [body(0, 10, -14, 14, 0), body(0, 16, 0, 0, 4), body(0, 10, 14, -14, 0), body(0, 16, 0, 0, 0)];
  }
  if (cycle === "run") {
    return [body(8, 6, -20, 18, 0), body(10, 8, -6, 6, 10), body(8, 6, 18, -20, 0), body(8, 12, 0, 0, 6)];
  }
  return [body(0, 8, 0, 0, 0), body(-4, -6, -4, 4, 0), body(6, 4, 8, -4, 0)];
}

export function poseGuides(cycle: PoseCycle, size: PoseSize): { x: number; y: number; color: string }[][] {
  return framesFor(cycle).map((bones) => bonesToPixels(bones, size));
}

export function tintChannel(channel: number, tint: number, keep: number): number {
  return Math.floor(channel * keep + tint * (1 - keep));
}

export const ONION_PREVIOUS = { red: 70, green: 110, blue: 180, keep: 0.35 };
export const ONION_NEXT = { red: 180, green: 110, blue: 60, keep: 0.35 };
