export interface EvalRow {
  id: string;
  ok: boolean;
  note: string;
  issues?: number;
}

export function renderSummary(rows: readonly EvalRow[]): string {
  const lines = ["# Eval summary", "", "| Brief | Result | Issues | Note |", "| --- | --- | --- | --- |"];
  for (const row of rows) {
    const note = row.note.replace(/\|/g, "/").replace(/\n/g, " ");
    lines.push(`| ${row.id} | ${row.ok ? "ok" : "fail"} | ${row.issues ?? ""} | ${note} |`);
  }
  lines.push("");
  return lines.join("\n");
}

export function parseSummary(markdown: string): EvalRow[] {
  const rows: EvalRow[] = [];
  for (const line of markdown.split(/\r?\n/)) {
    if (!line.startsWith("| ") || line.includes("---") || line.includes("Brief")) continue;
    const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
    if (cells.length < 4) continue;
    const issues = cells[2] === "" ? undefined : Number(cells[2]);
    rows.push({
      id: cells[0] ?? "",
      ok: cells[1] === "ok",
      issues: Number.isFinite(issues) ? issues : undefined,
      note: cells[3] ?? "",
    });
  }
  return rows;
}
