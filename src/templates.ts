import type { PixelSpec } from "./brief.ts";
import type { PalettePresetName } from "./palette-presets.ts";

export interface SpriteTemplate {
  name: string;
  width: number;
  height: number;
  palette: PalettePresetName;
  layers: string[];
  brief: PixelSpec;
}

export const SPRITE_TEMPLATES = {
  "character-16": template("character-16", 16, 16, "dusk-5", ["body", "fx"], "side", "character"),
  "character-32": template("character-32", 32, 32, "dusk-5", ["guides", "body", "fx"], "side", "character"),
  "character-64": template("character-64", 64, 64, "dusk-5", ["guides", "body", "fx"], "side", "character"),
  "scene-320x180": template("scene-320x180", 320, 180, "moss-5", ["bg-far", "bg-mid", "fg", "fx"], "side", "landscape"),
  "tile-16": template("tile-16", 16, 16, "ink-4", ["tile"], "top", "tile"),
  "tile-32": template("tile-32", 32, 32, "ink-4", ["tile"], "top", "tile"),
} as const;

export type SpriteTemplateName = keyof typeof SPRITE_TEMPLATES;

function template(
  name: string,
  width: number,
  height: number,
  palette: PalettePresetName,
  layers: string[],
  view: PixelSpec["view"],
  subject: string,
): SpriteTemplate {
  return {
    name,
    width,
    height,
    palette,
    layers,
    brief: {
      width,
      height,
      palette,
      view,
      light: "top-left",
      outline: subject === "landscape" || subject === "tile" ? "none" : "selective",
      subject,
    },
  };
}

export function spriteTemplate(name: string): SpriteTemplate {
  if (!Object.prototype.hasOwnProperty.call(SPRITE_TEMPLATES, name)) {
    throw new Error(`Unknown sprite template "${name}"`);
  }
  return SPRITE_TEMPLATES[name as SpriteTemplateName];
}
