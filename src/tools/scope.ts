import { z } from "zod";
import type { Router } from "../backend.ts";
import { clipPixels, intersectRects, type Point, type Rect } from "../scope.ts";

export const scopeShape = {
  selection: z
    .boolean()
    .optional()
    .describe("Limit the edit to the current selection bounds. An empty selection is an error."),
  scopeRect: z
    .object({
      x: z.number().int(),
      y: z.number().int(),
      width: z.number().int().min(1),
      height: z.number().int().min(1),
    })
    .optional()
    .describe("Limit the edit to this rectangle."),
  mask: z
    .array(z.object({ x: z.number().int(), y: z.number().int() }))
    .max(20000)
    .optional()
    .describe("Limit the edit to these pixels."),
};

type ScopeInput = { selection?: boolean; scopeRect?: Rect; mask?: Point[] };

function numberField(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
}

export async function resolveScope(
  router: Router,
  input: ScopeInput,
): Promise<{ rect?: Rect; mask?: Point[] } | null> {
  if (!input.selection && !input.scopeRect && !input.mask) return null;
  if (input.mask?.length === 0) throw new Error("mask is empty, so no pixel may change. Omit mask to edit everywhere.");
  let rect = input.scopeRect;
  if (input.selection) {
    const { result } = await router.call<Record<string, unknown>>("get_selection", {});
    const width = numberField(result.width);
    const height = numberField(result.height);
    if (result.isEmpty !== false || width < 1 || height < 1) {
      throw new Error("The selection is empty. Select pixels or pass scopeRect.");
    }
    const bounds = { x: numberField(result.x), y: numberField(result.y), width, height };
    rect = rect ? intersectRects(rect, bounds) : bounds;
    if (rect.width < 1 || rect.height < 1) {
      throw new Error("The selection and scopeRect do not overlap.");
    }
  }
  return { ...(rect ? { rect } : {}), ...(input.mask ? { mask: input.mask } : {}) };
}

export function scopePayload(scope: { rect?: Rect; mask?: Point[] } | null): Record<string, unknown> {
  if (!scope) return {};
  return {
    ...(scope.rect ? { clipRect: scope.rect } : {}),
    ...(scope.mask ? { clipMask: scope.mask } : {}),
  };
}

export function clipDraw<T extends Point>(pixels: readonly T[], scope: { rect?: Rect; mask?: Point[] } | null): T[] {
  if (!scope) return [...pixels];
  return clipPixels(pixels, scope);
}
