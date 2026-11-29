export const VIEWS = ["side", "front", "top", "three-quarter"] as const;
export const LIGHTS = ["top-left", "top", "top-right", "left", "right"] as const;
export const OUTLINES = ["none", "black", "dark", "selective"] as const;

export type View = (typeof VIEWS)[number];
export type LightDir = (typeof LIGHTS)[number];
export type OutlineStyle = (typeof OUTLINES)[number];

export interface PixelSpec {
  width: number;
  height: number;
  palette: string;
  view: View;
  light: LightDir;
  outline: OutlineStyle;
  subject: string;
}

const MARKER = "asepriteMcp";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], label: string): T {
  if (typeof value === "string" && (allowed as readonly string[]).includes(value)) return value as T;
  throw new Error(`${label} must be one of ${allowed.join(", ")}`);
}

export function parseBrief(value: unknown): PixelSpec {
  if (!isRecord(value)) throw new Error("Brief must be an object");
  const width = value.width;
  const height = value.height;
  if (typeof width !== "number" || !Number.isInteger(width) || width < 1 || width > 4096) {
    throw new Error("Brief width must be an integer from 1 to 4096");
  }
  if (typeof height !== "number" || !Number.isInteger(height) || height < 1 || height > 4096) {
    throw new Error("Brief height must be an integer from 1 to 4096");
  }
  if (typeof value.palette !== "string" || value.palette.trim() === "") {
    throw new Error("Brief palette is required");
  }
  if (typeof value.subject !== "string" || value.subject.trim() === "") {
    throw new Error("Brief subject is required");
  }
  return {
    width,
    height,
    palette: value.palette.trim(),
    view: oneOf(value.view, VIEWS, "Brief view"),
    light: oneOf(value.light, LIGHTS, "Brief light"),
    outline: oneOf(value.outline, OUTLINES, "Brief outline"),
    subject: value.subject.trim(),
  };
}

export function readBrief(data: string): PixelSpec | null {
  if (!data.trim()) return null;
  let root: unknown;
  try {
    root = JSON.parse(data);
  } catch {
    return null;
  }
  if (!isRecord(root) || !isRecord(root[MARKER])) return null;
  const brief = root[MARKER].brief;
  if (brief === undefined || brief === null) return null;
  return parseBrief(brief);
}

export function writeBrief(data: string, brief: PixelSpec): string {
  const spec = parseBrief(brief);
  let root: Record<string, unknown> = {};
  if (data.trim()) {
    try {
      const parsed = JSON.parse(data);
      if (isRecord(parsed)) root = { ...parsed };
      else root = { previousData: data };
    } catch {
      root = { previousData: data };
    }
  }
  const bucket = isRecord(root[MARKER]) ? { ...root[MARKER] } : {};
  bucket.brief = spec;
  root[MARKER] = bucket;
  return JSON.stringify(root);
}
