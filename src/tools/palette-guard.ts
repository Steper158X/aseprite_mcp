import type { Router } from "../backend.ts";
import { getPaletteLock, lockColors } from "../palette-lock.ts";
import { asArray } from "../protocol.ts";

export async function guardColors(router: Router, colors: readonly string[]): Promise<string[]> {
  const lock = getPaletteLock();
  if (lock === "off" || colors.length === 0) return [...colors];
  const { result } = await router.call<Record<string, unknown>>("get_palette", {});
  return lockColors(colors, asArray<string>(result.colors), lock);
}
