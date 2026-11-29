export interface EvalBrief {
  id: string;
  title: string;
  subject: string;
  width: number;
  height: number;
  template?: "character-32" | "scene-320x180" | "tile-16";
  particles?: "rain";
  rubric: "sprite" | "scene" | "hi-detail" | "effects";
}

export const EVAL_BRIEFS: readonly EvalBrief[] = [
  {
    id: "character-32",
    title: "32px character",
    subject: "side-view hero",
    width: 32,
    height: 32,
    template: "character-32",
    rubric: "sprite",
  },
  {
    id: "landscape-rain",
    title: "320x180 landscape with rain",
    subject: "hills with rain",
    width: 320,
    height: 180,
    template: "scene-320x180",
    particles: "rain",
    rubric: "scene",
  },
  {
    id: "object-128",
    title: "128px object",
    subject: "lantern",
    width: 128,
    height: 128,
    rubric: "hi-detail",
  },
  {
    id: "tile-16",
    title: "16px tile",
    subject: "grass tile",
    width: 16,
    height: 16,
    template: "tile-16",
    rubric: "sprite",
  },
];
