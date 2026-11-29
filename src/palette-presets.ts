export const PALETTE_PRESET_NAMES = [
  "pico-8",
  "game-boy",
  "cga",
  "dusk-5",
  "moss-5",
  "ink-4",
] as const;

export type PalettePresetName = (typeof PALETTE_PRESET_NAMES)[number];

const PRESETS: Record<PalettePresetName, readonly string[]> = {
  // Published PICO-8 16-color palette.
  "pico-8": [
    "#000000",
    "#1d2b53",
    "#7e2553",
    "#008751",
    "#ab5236",
    "#5f574f",
    "#c2c3c7",
    "#fff1e8",
    "#ff004d",
    "#ffa300",
    "#ffec27",
    "#00e436",
    "#29adff",
    "#83769c",
    "#ff77a8",
    "#ffccaa",
  ],
  // Commonly published DMG greens.
  "game-boy": ["#0f380f", "#306230", "#8bac0f", "#9bbc0f"],
  // IBM CGA 16-color set, including the brown at #aa5500.
  cga: [
    "#000000",
    "#0000aa",
    "#00aa00",
    "#00aaaa",
    "#aa0000",
    "#aa00aa",
    "#aa5500",
    "#aaaaaa",
    "#555555",
    "#5555ff",
    "#55ff55",
    "#55ffff",
    "#ff5555",
    "#ff55ff",
    "#ffff55",
    "#ffffff",
  ],
  // Original ramps. Shadows are cooler; the light end is warmer.
  "dusk-5": ["#1a1428", "#3c3a72", "#8d4e6a", "#e07a45", "#f6d6a4"],
  "moss-5": ["#122018", "#2c5a34", "#5d8a38", "#a8c45c", "#e7f0c4"],
  "ink-4": ["#14141c", "#3a4668", "#d7cbb6", "#d4533c"],
};

export function listPalettePresets(): { name: PalettePresetName; colors: string[] }[] {
  return PALETTE_PRESET_NAMES.map((name) => ({ name, colors: [...PRESETS[name]] }));
}

export function palettePreset(name: string): string[] {
  if (!isPalettePresetName(name)) {
    throw new Error(
      `Unknown palette preset "${name}". Expected one of: ${PALETTE_PRESET_NAMES.join(", ")}`,
    );
  }
  return [...PRESETS[name]];
}

export function isPalettePresetName(name: string): name is PalettePresetName {
  return (PALETTE_PRESET_NAMES as readonly string[]).includes(name);
}
