import { hexAlpha, normalizeHex, toOklab } from "./color.ts";

export const PARTICLE_EFFECTS = [
  "rain",
  "snow",
  "leaves",
  "fire",
  "smoke",
  "sparks",
  "fireflies",
  "dust",
] as const;

export type ParticleEffect = (typeof PARTICLE_EFFECTS)[number];

export type GlyphPixel = { x: number; y: number; colorIndex: number };

export type ParticleInput = {
  width: number;
  height: number;
  frames: number;
  count: number;
  seed: number;
  palette: readonly string[];
  depthLayers?: number;
  effect?: ParticleEffect;
  glyph?: readonly GlyphPixel[];
  angle?: number;
  speed?: number;
  wind?: number;
  gravity?: number;
  spawn?: { x: number; y: number; width: number; height: number };
  allowSemiTransparent?: boolean;
  layer?: string;
};

export type ParticlePixel = { x: number; y: number; color: string };

export type ParticleFrame = {
  frame: number;
  layers: { name: string; pixels: ParticlePixel[] }[];
};

export type ParticleAnchor = { x: number; y: number };

export type ParticleTrack = {
  depth: number;
  layer: string;
  x0: number;
  y0: number;
  cyclesX: number;
  cyclesY: number;
  wobble: number;
  phase: number;
  size: number;
  color: string;
  anchors: ParticleAnchor[];
};

export type ParticleSim = {
  frames: ParticleFrame[];
  tracks: ParticleTrack[];
  layerNames: string[];
};

type Preset = {
  glyph: GlyphPixel[];
  angle: number;
  speed: number;
  wind: number;
  gravity: number;
  wobble: number;
};

const dot = (colorIndex = 0): GlyphPixel[] => [{ x: 0, y: 0, colorIndex }];

const PRESETS: Record<ParticleEffect, Preset> = {
  rain: {
    glyph: [
      { x: 0, y: 0, colorIndex: 0 },
      { x: 0, y: 1, colorIndex: 0 },
      { x: 0, y: 2, colorIndex: 0 },
    ],
    angle: 100,
    speed: 4,
    wind: 0.6,
    gravity: 0,
    wobble: 0,
  },
  snow: { glyph: dot(), angle: 90, speed: 1.2, wind: 0.3, gravity: 0, wobble: 1 },
  leaves: {
    glyph: [
      { x: 0, y: 0, colorIndex: 0 },
      { x: 1, y: 0, colorIndex: 0 },
      { x: 0, y: 1, colorIndex: 0 },
      { x: 1, y: 1, colorIndex: 0 },
    ],
    angle: 80,
    speed: 1.4,
    wind: 0.8,
    gravity: 0.4,
    wobble: 2,
  },
  fire: { glyph: dot(), angle: -90, speed: 1.6, wind: 0, gravity: 0, wobble: 1 },
  smoke: {
    glyph: [
      { x: 0, y: 0, colorIndex: 0 },
      { x: 1, y: 0, colorIndex: 0 },
      { x: 0, y: 1, colorIndex: 0 },
    ],
    angle: -80,
    speed: 1,
    wind: 0.4,
    gravity: 0,
    wobble: 1,
  },
  sparks: { glyph: dot(), angle: -70, speed: 2.2, wind: 0.3, gravity: 0.5, wobble: 0 },
  fireflies: { glyph: dot(), angle: 15, speed: 0.7, wind: 0, gravity: 0, wobble: 2 },
  dust: { glyph: dot(), angle: 8, speed: 0.6, wind: 0.5, gravity: 0, wobble: 0 },
};

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mod(value: number, span: number): number {
  if (span <= 0) return 0;
  return ((value % span) + span) % span;
}

/** Whole canvas crossings so a constant velocity lands on its start after `frames`. */
export function loopCycles(pixelsPerFrame: number, span: number, frames: number): number {
  if (span <= 0 || frames <= 0) return 0;
  let cycles = Math.round((pixelsPerFrame * frames) / span);
  if (pixelsPerFrame !== 0 && cycles === 0) cycles = pixelsPerFrame > 0 ? 1 : -1;
  return cycles;
}

export function wrapOffset(cycles: number, span: number, frames: number, t: number): number {
  if (frames <= 0) return 0;
  return Math.round((cycles * span * t) / frames);
}

export function wobbleAt(amplitude: number, phase: number, frames: number, t: number): number {
  if (amplitude === 0 || frames <= 0) return 0;
  return Math.round(Math.sin((2 * Math.PI * t) / frames + phase) * amplitude);
}

export function depthLayerName(prefix: string, index: number, count: number): string {
  if (count <= 1) return prefix;
  if (count === 2) return index === 0 ? `${prefix}-far` : `${prefix}-near`;
  if (count === 3) {
    return [`${prefix}-far`, `${prefix}-mid`, `${prefix}-near`][index] ?? `${prefix}-${index + 1}`;
  }
  return `${prefix}-${index + 1}`;
}

function depthSize(index: number, count: number): number {
  if (count <= 1) return 1;
  const t = index / (count - 1);
  if (t < 0.34) return 1;
  if (t < 0.67) return 2;
  return 3;
}

function depthSpeed(index: number, count: number): number {
  if (count <= 1) return 1;
  const t = index / (count - 1);
  return 0.45 + t * 0.95;
}

function opaqueColors(palette: readonly string[]): string[] {
  const colors: string[] = [];
  for (const entry of palette) {
    let hex: string;
    try {
      hex = normalizeHex(entry);
    } catch {
      continue;
    }
    if (hexAlpha(hex) === 0) continue;
    colors.push(hex);
  }
  return colors;
}

function byLightness(colors: readonly string[]): string[] {
  return [...colors].sort((a, b) => toOklab(a).L - toOklab(b).L);
}

function paintColor(hex: string, allowSemiTransparent: boolean): string | null {
  const color = normalizeHex(hex);
  if (hexAlpha(color) === 0) return null;
  if (allowSemiTransparent) return color;
  return `${color.slice(0, 7)}ff`;
}

function scaledGlyph(glyph: readonly GlyphPixel[], size: number): GlyphPixel[] {
  const pixels: GlyphPixel[] = [];
  for (const pixel of glyph) {
    for (let dy = 0; dy < size; dy++) {
      for (let dx = 0; dx < size; dx++) {
        pixels.push({
          x: pixel.x * size + dx,
          y: pixel.y * size + dy,
          colorIndex: pixel.colorIndex,
        });
      }
    }
  }
  return pixels;
}

export function simulateParticles(input: ParticleInput): ParticleSim {
  const width = Math.trunc(input.width);
  const height = Math.trunc(input.height);
  const frames = Math.trunc(input.frames);
  const count = Math.trunc(input.count);
  const depthLayers = Math.trunc(input.depthLayers ?? 2);
  if (width < 1 || height < 1) throw new Error("Particle canvas width and height must be positive");
  if (frames < 2 || frames > 32) throw new Error("Particle frame count must be from 2 to 32");
  if (count < 1 || count > 400) throw new Error("Particle count must be from 1 to 400");
  if (depthLayers < 1 || depthLayers > 4) throw new Error("Depth layers must be from 1 to 4");
  if (!input.effect && (!input.glyph || input.glyph.length === 0)) {
    throw new Error("Pass an effect preset or a custom glyph");
  }
  if (input.glyph && input.glyph.length > 64) throw new Error("A particle glyph can have at most 64 pixels");

  const preset = input.effect ? PRESETS[input.effect] : undefined;
  const custom = input.glyph !== undefined && input.glyph.length > 0;
  const glyph = custom ? input.glyph! : preset!.glyph;
  const angle = input.angle ?? preset?.angle ?? 90;
  const speed = input.speed ?? preset?.speed ?? 1;
  const wind = input.wind ?? preset?.wind ?? 0;
  const gravity = input.gravity ?? preset?.gravity ?? 0;
  const wobbleAmp = preset?.wobble ?? 0;
  const allowSemi = input.allowSemiTransparent === true;
  const prefix = input.layer?.trim() || "fx";
  const spawn = input.spawn ?? { x: 0, y: 0, width, height };
  if (spawn.width < 1 || spawn.height < 1) throw new Error("Spawn region width and height must be positive");

  const palette = opaqueColors(input.palette);
  if (!custom && palette.length === 0) throw new Error("The palette has no opaque color for particles");
  const sorted = byLightness(palette);
  const random = mulberry32(input.seed);
  const layerNames = Array.from({ length: depthLayers }, (_, index) =>
    depthLayerName(prefix, index, depthLayers),
  );
  const perLayer = Array.from({ length: depthLayers }, (_, index) => {
    const base = Math.floor(count / depthLayers);
    return base + (index < count % depthLayers ? 1 : 0);
  });

  const tracks: ParticleTrack[] = [];
  const frameLayers: ParticlePixel[][][] = Array.from({ length: frames }, () =>
    Array.from({ length: depthLayers }, () => []),
  );

  for (let depth = 0; depth < depthLayers; depth++) {
    const t = depthLayers === 1 ? 1 : depth / (depthLayers - 1);
    const size = depthSize(depth, depthLayers);
    const speedScale = depthSpeed(depth, depthLayers);
    const wobble = Math.round(wobbleAmp * (0.35 + t * 0.65));
    const depthColor = sorted[Math.round(t * (sorted.length - 1))] ?? sorted[0] ?? "#ffffffff";
    const stamp = scaledGlyph(glyph, size);
    const colorOf = (pixel: GlyphPixel): string => {
      if (!custom) {
        const color = paintColor(depthColor, allowSemi);
        if (!color) throw new Error("Particle color is transparent");
        return color;
      }
      const raw = input.palette[pixel.colorIndex];
      if (raw === undefined) throw new Error(`colorIndex ${pixel.colorIndex} is outside the palette`);
      const color = paintColor(raw, allowSemi);
      if (!color) throw new Error(`colorIndex ${pixel.colorIndex} is transparent`);
      return color;
    };
    const rad = (angle * Math.PI) / 180;
    const vx = Math.cos(rad) * speed * speedScale + wind;
    const vy = Math.sin(rad) * speed * speedScale + gravity;
    const cyclesX = loopCycles(vx, width, frames);
    const cyclesY = loopCycles(vy, height, frames);

    for (let n = 0; n < (perLayer[depth] ?? 0); n++) {
      const x0 = mod(spawn.x + Math.floor(random() * spawn.width), width);
      const y0 = mod(spawn.y + Math.floor(random() * spawn.height), height);
      const phase = random() * Math.PI * 2;
      const anchors: ParticleAnchor[] = [];
      for (let frame = 0; frame < frames; frame++) {
        const x = mod(x0 + wrapOffset(cyclesX, width, frames, frame) + wobbleAt(wobble, phase, frames, frame), width);
        const y = mod(y0 + wrapOffset(cyclesY, height, frames, frame), height);
        anchors.push({ x, y });
        for (const pixel of stamp) {
          frameLayers[frame]?.[depth]?.push({
            x: mod(x + pixel.x, width),
            y: mod(y + pixel.y, height),
            color: colorOf(pixel),
          });
        }
      }
      tracks.push({
        depth,
        layer: layerNames[depth] ?? prefix,
        x0,
        y0,
        cyclesX,
        cyclesY,
        wobble,
        phase,
        size,
        color: colorOf(glyph[0] ?? { x: 0, y: 0, colorIndex: 0 }),
        anchors,
      });
    }
  }

  return {
    layerNames,
    tracks,
    frames: frameLayers.map((layers, index) => ({
      frame: index + 1,
      layers: layers.map((pixels, depth) => ({
        name: layerNames[depth] ?? prefix,
        pixels,
      })),
    })),
  };
}
