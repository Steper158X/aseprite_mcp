import {
  deltaE,
  hexAlpha,
  isTransparent,
  nearestPaletteColor,
  normalizeHex,
  PALETTE_MATCH_DISTANCE,
  snapHex,
  toOklab,
  toOklch,
} from "./color.ts";

export type LintSeverity = "info" | "warn" | "error";

export type LintIssue = {
  type: string;
  severity: LintSeverity;
  hint: string;
  x?: number;
  y?: number;
  pixels?: { x: number; y: number }[];
  frames?: number[];
};

export type SpriteFrame = { frameNumber: number; durationMs: number };
export type SpriteTag = { fromFrame: number; toFrame: number };

const MAX_PIXELS = 24;
const HUE_CLUSTER_GAP = 36;

type Point = { x: number; y: number };

function cell(rows: readonly (readonly string[])[], x: number, y: number): string | null {
  const row = rows[y];
  if (!row || x < 0 || x >= row.length) return null;
  return row[x] ?? null;
}

function sameColor(a: string | null, b: string | null): boolean {
  return a !== null && b !== null && normalizeHex(a) === normalizeHex(b);
}

function capPixels(points: Point[]): { x?: number; y?: number; pixels?: Point[]; extra: number } {
  if (points.length === 0) return { extra: 0 };
  const first = points[0]!;
  const pixels = points.slice(0, MAX_PIXELS);
  return { x: first.x, y: first.y, pixels, extra: Math.max(0, points.length - pixels.length) };
}

function hintWithExtra(hint: string, extra: number): string {
  return extra > 0 ? `${hint} (${extra} more)` : hint;
}

function uniqueOpaque(colors: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const color of colors) {
    const hex = normalizeHex(color);
    if (!isTransparent(hex)) seen.add(hex);
  }
  return [...seen];
}

type Ramp = { hue: number | null; colors: string[] };

function buildRamps(colors: readonly string[], minLength: number): Ramp[] {
  const opaque = uniqueOpaque(colors);
  const neutral: string[] = [];
  const chromatic: { hex: string; H: number; L: number }[] = [];
  for (const hex of opaque) {
    const { C, H, L } = toOklch(hex);
    if (C < 0.02) neutral.push(hex);
    else chromatic.push({ hex, H, L });
  }
  const ramps: Ramp[] = [];
  if (neutral.length >= minLength) {
    neutral.sort((a, b) => toOklch(a).L - toOklch(b).L);
    ramps.push({ hue: null, colors: neutral });
  }
  chromatic.sort((a, b) => a.H - b.H);
  const clusters: { hex: string; H: number; L: number }[][] = [];
  for (const entry of chromatic) {
    const current = clusters[clusters.length - 1];
    const prev = current?.[current.length - 1];
    if (!current || !prev || entry.H - prev.H > HUE_CLUSTER_GAP) clusters.push([entry]);
    else current.push(entry);
  }
  const first = clusters[0];
  const last = clusters[clusters.length - 1];
  if (first && last && first !== last) {
    const wrap = first[0]!.H + 360 - last[last.length - 1]!.H;
    if (wrap <= HUE_CLUSTER_GAP) {
      clusters[0] = [...last, ...first];
      clusters.pop();
    }
  }
  for (const cluster of clusters) {
    if (cluster.length < minLength) continue;
    cluster.sort((a, b) => a.L - b.L);
    const hues = cluster.map((entry) => entry.H);
    const hue = hues.reduce((sum, value) => sum + value, 0) / hues.length;
    ramps.push({ hue, colors: cluster.map((entry) => entry.hex) });
  }
  return ramps;
}

export type ColorAnalysis = {
  count: number;
  unique: number;
  nearDuplicates: { a: string; b: string; deltaE: number }[];
  ramps: { hue: number | null; colors: string[] }[];
  contrast: { a: string; b: string; deltaE: number; issue: string }[];
};

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

export function analyzeColors(colors: readonly string[]): ColorAnalysis {
  const normalized = colors.map((color) => normalizeHex(color));
  const unique = [...new Set(normalized)];
  const opaque = unique.filter((color) => !isTransparent(color));
  const nearDuplicates: ColorAnalysis["nearDuplicates"] = [];
  for (let i = 0; i < opaque.length; i++) {
    for (let j = i + 1; j < opaque.length; j++) {
      const distance = deltaE(toOklab(opaque[i]!), toOklab(opaque[j]!));
      if (distance <= PALETTE_MATCH_DISTANCE) {
        nearDuplicates.push({ a: opaque[i]!, b: opaque[j]!, deltaE: round4(distance) });
      }
    }
  }
  const contrast: ColorAnalysis["contrast"] = [];
  for (const ramp of buildRamps(opaque, 3)) {
    for (let i = 1; i < ramp.colors.length; i++) {
      const a = ramp.colors[i - 1]!;
      const b = ramp.colors[i]!;
      const distance = deltaE(toOklab(a), toOklab(b));
      if (distance < 0.012) {
        contrast.push({ a, b, deltaE: round4(distance), issue: "ramp steps are too close to tell apart" });
      } else if (distance > 0.22) {
        contrast.push({ a, b, deltaE: round4(distance), issue: "ramp step jumps" });
      }
    }
  }
  return {
    count: unique.length,
    unique: opaque.length,
    nearDuplicates: nearDuplicates.slice(0, 12),
    ramps: buildRamps(opaque, 3).map((ramp) => ({ hue: ramp.hue, colors: ramp.colors })),
    contrast: contrast.slice(0, 12),
  };
}

export function shadeHex(
  input: string,
  palette: readonly string[],
  direction: "darker" | "lighter",
  steps = 1,
): string {
  if (!Number.isInteger(steps) || steps < 1 || steps > 8) {
    throw new Error("shade steps must be an integer from 1 to 8");
  }
  const hex = normalizeHex(input);
  if (isTransparent(hex)) return "#00000000";
  const nearest = nearestPaletteColor(hex, palette);
  if (!nearest) throw new Error("Palette has no opaque colors to shade with");
  const ramp = buildRamps(palette, 2).find((entry) => entry.colors.includes(nearest.hex));
  if (ramp) {
    const index = ramp.colors.indexOf(nearest.hex);
    const next = direction === "darker" ? index - steps : index + steps;
    const clamped = Math.max(0, Math.min(ramp.colors.length - 1, next));
    return ramp.colors[clamped]!;
  }
  const currentL = toOklch(nearest.hex).L;
  const ordered = uniqueOpaque(palette)
    .map((color) => ({ color, L: toOklch(color).L }))
    .filter((entry) => (direction === "darker" ? entry.L < currentL - 1e-4 : entry.L > currentL + 1e-4))
    .sort((a, b) => (direction === "darker" ? b.L - a.L : a.L - b.L));
  const pick = ordered[Math.min(steps, ordered.length) - 1];
  return pick?.color ?? nearest.hex;
}

export function shadeGrid(
  rows: readonly (readonly string[])[],
  originX: number,
  originY: number,
  palette: readonly string[],
  direction: "darker" | "lighter",
  steps = 1,
): { x: number; y: number; color: string }[] {
  const changed: { x: number; y: number; color: string }[] = [];
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y] ?? [];
    for (let x = 0; x < row.length; x++) {
      const before = normalizeHex(row[x] ?? "#00000000");
      const after = shadeHex(before, palette, direction, steps);
      if (after !== before) changed.push({ x: originX + x, y: originY + y, color: after });
    }
  }
  return changed;
}

export function snapGrid(
  rows: readonly (readonly string[])[],
  originX: number,
  originY: number,
  palette: readonly string[],
): { x: number; y: number; color: string }[] {
  const changed: { x: number; y: number; color: string }[] = [];
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y] ?? [];
    for (let x = 0; x < row.length; x++) {
      const before = normalizeHex(row[x] ?? "#00000000");
      const after = snapHex(before, palette);
      if (after !== before) changed.push({ x: originX + x, y: originY + y, color: after });
    }
  }
  return changed;
}

function rowSignature(row: readonly string[]): string | null {
  const runs: string[] = [];
  let i = 0;
  while (i < row.length) {
    const color = normalizeHex(row[i] ?? "#00000000");
    let j = i + 1;
    while (j < row.length && normalizeHex(row[j] ?? "") === color) j++;
    if (!isTransparent(color)) runs.push(`${j - i}:${color}`);
    i = j;
  }
  if (runs.length < 2 || runs.some((run) => Number.parseInt(run, 10) < 2)) return null;
  return runs.join(",");
}

function collectBanding(
  rows: readonly (readonly string[])[],
  originX: number,
  originY: number,
  axis: "row" | "column",
): LintIssue[] {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const lines: string[][] = [];
  if (axis === "row") {
    for (const row of rows) lines.push([...row]);
  } else {
    for (let x = 0; x < width; x++) {
      const column: string[] = [];
      for (let y = 0; y < height; y++) column.push(rows[y]?.[x] ?? "#00000000");
      lines.push(column);
    }
  }
  const issues: LintIssue[] = [];
  let index = 0;
  while (index < lines.length) {
    const signature = rowSignature(lines[index] ?? []);
    if (!signature) {
      index += 1;
      continue;
    }
    let end = index + 1;
    while (end < lines.length && rowSignature(lines[end] ?? []) === signature) end += 1;
    if (end - index >= 3) {
      const x = axis === "row" ? originX : originX + index;
      const y = axis === "row" ? originY + index : originY;
      issues.push({
        type: "banding",
        severity: "warn",
        x,
        y,
        hint: "Break the repeated equal-width color bands so the gradient steps vary",
      });
    }
    index = Math.max(end, index + 1);
    if (issues.length >= 6) break;
  }
  return issues;
}

function edgeRuns(
  points: Point[],
  axis: "x" | "y",
): { start: Point; length: number }[] {
  const key = axis === "x" ? "x" : "y";
  const other = axis === "x" ? "y" : "x";
  const ordered = [...points].sort((a, b) => a[key] - b[key] || a[other] - b[other]);
  const sequences: Point[][] = [];
  for (const point of ordered) {
    const current = sequences[sequences.length - 1];
    const prev = current?.[current.length - 1];
    if (!current || !prev || point[key] !== prev[key] + 1) sequences.push([point]);
    else current.push(point);
  }
  const runs: { start: Point; length: number }[] = [];
  for (const sequence of sequences) {
    let start = sequence[0]!;
    let length = 1;
    for (let i = 1; i < sequence.length; i++) {
      const point = sequence[i]!;
      if (point[other] === start[other]) length += 1;
      else {
        runs.push({ start, length });
        start = point;
        length = 1;
      }
    }
    runs.push({ start, length });
  }
  return runs;
}

function jaggyIssues(runs: { start: Point; length: number }[]): LintIssue[] {
  const issues: LintIssue[] = [];
  let index = 0;
  while (index < runs.length) {
    let end = index;
    while (end + 1 < runs.length) {
      const prev = runs[end]!;
      const next = runs[end + 1]!;
      const adjacent =
        Math.abs(next.start.x - prev.start.x) <= prev.length + 1 &&
        Math.abs(next.start.y - prev.start.y) <= prev.length + 1;
      if (!adjacent) break;
      end += 1;
    }
    const group = runs.slice(index, end + 1);
    if (group.length >= 4) {
      const lengths = group.map((run) => run.length);
      const min = Math.min(...lengths);
      const max = Math.max(...lengths);
      if (max - min >= 2) {
        const worst = group.reduce((a, b) => (b.length > a.length ? b : a));
        issues.push({
          type: "jaggy",
          severity: "warn",
          x: worst.start.x,
          y: worst.start.y,
          hint: "Even out the stair steps so the run lengths differ by at most one pixel",
        });
      }
    }
    index = end + 1;
    if (issues.length >= 8) break;
  }
  return issues;
}

export function lintFrames(frames: readonly SpriteFrame[], tags: readonly SpriteTag[]): LintIssue[] {
  if (frames.length <= 1) return [];
  const issues: LintIssue[] = [];
  const covered = new Set<number>();
  for (const tag of tags) {
    for (let frame = tag.fromFrame; frame <= tag.toFrame; frame++) covered.add(frame);
  }
  const missing = frames.map((frame) => frame.frameNumber).filter((frame) => !covered.has(frame));
  if (missing.length > 0) {
    issues.push({
      type: "untagged-frames",
      severity: "warn",
      frames: missing,
      hint: "Add a tag that covers every animation frame",
    });
  }
  if (frames.length > 2 && frames.every((frame) => frame.durationMs === frames[0]?.durationMs)) {
    issues.push({
      type: "uniform-timing",
      severity: "info",
      frames: frames.map((frame) => frame.frameNumber),
      hint: "Vary the frame durations so the loop has a hold or a beat",
    });
  }
  return issues;
}

function tileSeams(
  rows: readonly (readonly string[])[],
  originX: number,
  originY: number,
): LintIssue[] {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  if (width < 2 || height < 2) return [];
  const seamX: Point[] = [];
  const seamY: Point[] = [];
  for (let y = 0; y < height; y++) {
    if (rows[y]?.[0] !== rows[y]?.[width - 1]) seamX.push({ x: originX, y: originY + y });
  }
  for (let x = 0; x < width; x++) {
    if (rows[0]?.[x] !== rows[height - 1]?.[x]) seamY.push({ x: originX + x, y: originY });
  }
  const issues: LintIssue[] = [];
  const add = (type: string, points: Point[], hint: string) => {
    if (points.length === 0) return;
    const capped = capPixels(points);
    issues.push({
      type,
      severity: "warn",
      hint: hintWithExtra(hint, capped.extra),
      x: capped.x,
      y: capped.y,
      pixels: capped.pixels,
    });
  };
  add("tile-seam-x", seamX, "Make the left and right edge pixels match so the image tiles horizontally");
  add("tile-seam-y", seamY, "Make the top and bottom edge pixels match so the image tiles vertically");
  return issues;
}

export function lintSprite(input: {
  rows: readonly (readonly string[])[];
  originX?: number;
  originY?: number;
  palette?: readonly string[];
  frames?: readonly SpriteFrame[];
  tags?: readonly SpriteTag[];
  /** Opposite edges must match so the image can tile. */
  tileable?: boolean;
  /** Looser color budget. Orphans and banding are notes. */
  scene?: boolean;
}): LintIssue[] {
  const originX = input.originX ?? 0;
  const originY = input.originY ?? 0;
  const rows = input.rows.map((row) => row.map((color) => normalizeHex(color)));
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const issues: LintIssue[] = [];
  const palette = input.palette ?? [];
  const paletteNorm: string[] = [];
  const paletteSet = new Set<string>();
  for (const color of palette) {
    try {
      const hex = normalizeHex(color);
      paletteNorm.push(hex);
      paletteSet.add(hex);
    } catch {
      // Skip a palette entry that is not hex. The rest of the lint still runs.
    }
  }

  const offPalette: Point[] = [];
  const orphans: Point[] = [];
  const doubled: Point[] = [];
  const broken: Point[] = [];
  const semi: Point[] = [];
  const seen = new Map<string, Point>();

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const color = rows[y]?.[x];
      if (!color) continue;
      const alpha = hexAlpha(color);
      if (alpha === 0) {
        const left = cell(rows, x - 1, y);
        const right = cell(rows, x + 1, y);
        const up = cell(rows, x, y - 1);
        const down = cell(rows, x, y + 1);
        const horizontal =
          left &&
          right &&
          hexAlpha(left) === 255 &&
          sameColor(left, right);
        const vertical =
          up &&
          down &&
          hexAlpha(up) === 255 &&
          sameColor(up, down);
        if (horizontal || vertical) broken.push({ x: originX + x, y: originY + y });
        continue;
      }
      if (alpha < 255) semi.push({ x: originX + x, y: originY + y });
      if (!seen.has(color)) seen.set(color, { x: originX + x, y: originY + y });
      if (paletteSet.size > 0 && !paletteSet.has(color)) {
        const nearest = nearestPaletteColor(color, paletteNorm);
        if (nearest && nearest.distance > PALETTE_MATCH_DISTANCE) {
          offPalette.push({ x: originX + x, y: originY + y });
        }
      }
      let neighbors = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          if (sameColor(cell(rows, x + dx, y + dy), color)) neighbors += 1;
        }
      }
      if (neighbors === 0 && width * height > 1) orphans.push({ x: originX + x, y: originY + y });

      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const;
      for (const [dx, dy] of dirs) {
        const outside = cell(rows, x - dx, y - dy);
        const inside = cell(rows, x + dx, y + dy);
        const beyond = cell(rows, x + dx * 2, y + dy * 2);
        const outsideEmpty = outside === null || isTransparent(outside);
        if (outsideEmpty && sameColor(inside, color) && !sameColor(beyond, color)) {
          doubled.push({ x: originX + x, y: originY + y });
          break;
        }
      }
    }
  }

  const addPoints = (type: string, severity: LintSeverity, points: Point[], hint: string) => {
    if (points.length === 0) return;
    const capped = capPixels(points);
    issues.push({
      type,
      severity,
      hint: hintWithExtra(hint, capped.extra),
      x: capped.x,
      y: capped.y,
      pixels: capped.pixels,
    });
  };

  addPoints("off-palette", "warn", offPalette, "Snap the pixel to the nearest palette color");
  addPoints(
    "orphan",
    input.scene ? "info" : "warn",
    orphans,
    "Erase the stray pixel or connect it to the same color",
  );
  addPoints("doubled-outline", "warn", doubled, "Thin the outline to one pixel");
  addPoints("broken-outline", "warn", broken, "Close the 1px gap in the outline");
  addPoints("semi-transparent", "warn", semi, "Use a fully opaque or fully transparent pixel");

  const bands = [
    ...collectBanding(rows, originX, originY, "row"),
    ...collectBanding(rows, originX, originY, "column"),
  ];
  if (input.scene) {
    for (const issue of bands) issue.severity = "info";
  }
  issues.push(...bands);
  if (input.tileable) issues.push(...tileSeams(rows, originX, originY));

  const bottom: Point[] = [];
  const right: Point[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const color = rows[y]?.[x];
      if (!color || isTransparent(color)) continue;
      const below = cell(rows, x, y + 1);
      const beside = cell(rows, x + 1, y);
      if (below === null || isTransparent(below)) bottom.push({ x: originX + x, y: originY + y });
      if (beside === null || isTransparent(beside)) right.push({ x: originX + x, y: originY + y });
    }
  }
  issues.push(...jaggyIssues(edgeRuns(bottom, "x")));
  issues.push(...jaggyIssues(edgeRuns(right, "y")));

  const spriteLimit = Math.max(4, Math.ceil(Math.sqrt(width * height) / 2));
  const limit = input.scene ? Math.max(32, spriteLimit) : spriteLimit;
  if (seen.size > limit) {
    const extra = [...seen.entries()][limit];
    issues.push({
      type: "too-many-colors",
      severity: "info",
      x: extra?.[1].x,
      y: extra?.[1].y,
      hint: `${seen.size} colors in ${width}x${height} (budget ${limit}); merge the closest shades`,
    });
  }

  if (input.frames) issues.push(...lintFrames(input.frames, input.tags ?? []));
  return issues;
}
