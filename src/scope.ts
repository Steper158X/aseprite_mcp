export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export function intersectRects(a: Rect, b: Rect): Rect {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) };
}

export function clipPixels<T extends Point>(
  pixels: readonly T[],
  scope: { rect?: Rect; mask?: readonly Point[] },
): T[] {
  const mask = scope.mask ? new Set(scope.mask.map((point) => `${point.x},${point.y}`)) : null;
  return pixels.filter((pixel) => {
    const rect = scope.rect;
    if (rect && (pixel.x < rect.x || pixel.y < rect.y || pixel.x >= rect.x + rect.width || pixel.y >= rect.y + rect.height)) {
      return false;
    }
    if (mask && !mask.has(`${pixel.x},${pixel.y}`)) return false;
    return true;
  });
}
