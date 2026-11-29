import { lintSprite, type LintIssue } from "./pixel-lint.ts";
import type { Rect } from "./scope.ts";

export interface TileCell extends Rect {
  column: number;
  row: number;
}

export function tileCells(columns: number, rows: number, tile: number): TileCell[] {
  if (columns < 1 || rows < 1 || tile < 1) throw new Error("columns, rows, and tile must be at least 1");
  const cells: TileCell[] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      cells.push({
        column,
        row,
        x: column * tile,
        y: row * tile,
        width: tile,
        height: tile,
      });
    }
  }
  return cells;
}

export function tileGuidePixels(
  columns: number,
  rows: number,
  tile: number,
  color = "#000000ff",
): { x: number; y: number; color: string }[] {
  const width = columns * tile;
  const height = rows * tile;
  const pixels: { x: number; y: number; color: string }[] = [];
  for (let x = 0; x < width; x++) {
    for (let row = 0; row <= rows; row++) {
      const y = row * tile;
      if (y >= height) continue;
      pixels.push({ x, y, color });
    }
  }
  for (let y = 0; y < height; y++) {
    for (let column = 0; column <= columns; column++) {
      const x = column * tile;
      if (x >= width) continue;
      pixels.push({ x, y, color });
    }
  }
  return pixels;
}

export function tileSeams(
  rows: readonly (readonly string[])[],
  tile: number,
): { column: number; row: number; issues: LintIssue[] }[] {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  if (tile < 1 || width % tile !== 0 || height % tile !== 0) {
    throw new Error(`Sprite ${width}x${height} is not a grid of ${tile}px tiles`);
  }
  const found = [];
  for (const cell of tileCells(width / tile, height / tile, tile)) {
    const slice = rows.slice(cell.y, cell.y + tile).map((row) => row.slice(cell.x, cell.x + tile));
    const issues = lintSprite({ rows: slice, tileable: true, originX: cell.x, originY: cell.y }).filter((issue) =>
      issue.type.startsWith("tile-seam"),
    );
    found.push({ column: cell.column, row: cell.row, issues });
  }
  return found;
}
