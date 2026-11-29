# Workflow: Brief to Done

Work in passes from big to small, and look at the image after every pass. Never draw blind for more than one pass.
Read `rules://core` before drawing. Animation is `rules://animation`. Critique is `rules://critique`.

## Tools (Aseprite MCP)
| Need | Tool |
|---|---|
| Canvas, sprites | `new_sprite`, `get_sprite_info`, `resize_sprite`, `crop_sprite`, `save_sprite` |
| Palette | `apply_palette_preset` (`pico-8`, `game-boy`, `cga`, `dusk-5`, `moss-5`, `ink-4`), `palette_ramp`, `palette_lock` (`off`, `reject`, `snap`), `palette_analyze`, `set_palette`, `get_palette`, `set_palette_color` |
| Layers | `add_layer`, `set_layer_props` (visibility/opacity), `duplicate_layer` |
| Drawing | `draw_ascii` (paints a `get_ascii` grid; `.` erases), `draw_pixel_art`, `draw_pixels`, `draw_line`, `draw_rect`, `draw_ellipse`, `fill_area`, `recolor_shade`, `snap_to_palette`, `clear`, `undo`/`redo` |
| Looking | `get_screenshot` (nearest-neighbor, default long side 1024, optional `grid`; pass `rect` to zoom a crop, omit it to fit the whole sprite), `get_ascii` (pass `rect` to read a chunk), `get_pixels` (raw hex, max 256x256) |
| Check | `validate_sprite` (off-palette, orphans, outlines, banding, jaggies, alpha, color count, tags, timing; `rect` for a chunk, `tileable` for edge wrap, `scene` for a looser color budget) |
| Large canvas | `get_screenshot` with `rect`, `get_ascii` with `rect`, `validate_sprite` with `rect`. See `rules://hi-detail`. |
| Scenes and effects | `scene_layers`, `generate_particles`. See `rules://landscape` and `rules://effects`. |
| Optional | `run_lua` (only if `ASEPRITE_MCP_ALLOW_LUA=1`), useful for custom checks |
| Animation | `add_frame`, `set_frame_duration`, `add_tag`, `link_cels`, `export_spritesheet` (see `animation.md`) |

**Inspect** means three looks: (1) `get_screenshot` at 1x scale for readability, (2) `get_screenshot` at 4–8x (`scale`, or the default 1024px `maxSize`) for pixel-level faults, (3) `get_ascii` (or `get_pixels`) to count colors and find orphans, doubles and jaggies by coordinate.

## Step 0: Brief (write it before drawing)
Fill in every field. If the request leaves one open, choose a default from `core.md` and state it.
```
subject:      what it is, plus 1–2 identity features
canvas:       16 / 32 / 64 (WxH), transparent background yes/no
view:         side / 3/4 / top-down / isometric
palette:      max N colors (core.md §4); existing palette name or "custom"
light:        direction (default top-left front)
outline:      full / selective / sel-out
animation:    none, or which cycles + frame counts (animation.md)
done means:   anything extra the requester asked for
```

## Step 1: Palette
- Build ramps with `palette_ramp` (core.md §5), or load `apply_palette_preset`, then `set_palette` for anything custom. Set `palette_lock` to `reject` or `snap`. Draw only with palette colors from here on.
- Inspect with `palette_analyze` and a screenshot of the ramps. Check monotonic value, hue shift, and that no two swatches look alike.

## Step 2: Silhouette
- On layer `silhouette`, draw the whole subject in one mid color with `draw_pixel_art`. Plan proportions using the core.md §2 table.
- Inspect at 1x. Can you name the subject and the pose from shape alone? Are the identity features outside the body mass? Is the baseline right, with margins of at least 1 px?
- Fix the shape now. Shape problems get more expensive at every later step. Edit wrong pixels with `get_ascii` and `draw_ascii`.

## Step 3: Flat base colors
- Add layer `base` and fill each material with its base (mid) tone. Hide `silhouette`.
- Inspect: every part has a clear value difference from its neighbours (grayscale or squint check). Color count is within budget.

## Step 4: Shading
- Fix the light direction from the brief. Lay the shadow shapes first, then the lights, then at most one specular per glossy object. `recolor_shade` steps existing pixels along the ramp; `snap_to_palette` pulls strays back onto it.
- Inspect at 4–8x for pillow shading, banding, soft gradients on flat planes, and noise. Inspect at 1x: do 2–3 big value masses read?

## Step 5: Outline
- Apply the outline style chosen in the brief (core.md §8): 1 px, connected only at corners.
- Clean every line: identical segment runs on slopes, monotonic runs on curves, intentional points at the tips.
- Inspect at 4–8x plus `get_ascii`. `validate_sprite` lists doubles, broken outlines, and jaggies by coordinate. Fix them.

## Step 6: Details and AA
- Add details only where the canvas size allows (core.md §2). Eyes and the focal area come first.
- Add interior AA only where it improves a 2-px-or-longer step. Never on the outer edge.

## Step 7: Check and cleanup
- Run `validate_sprite`:
  - every pixel is in the palette and fully opaque or fully transparent (alpha 0 or 255)
  - color count is at most the budget
  - list the orphans (only intentional ones remain)
  - no stray pixels outside the silhouette; no holes inside it
  - nothing touches the canvas edge unless intended
- Readability pass: 1x, 4x, dark background, light background, flipped horizontally, grayscale.
- Flatten or name the layers clearly. `save_sprite`.

## Definition of done (all must hold)
1. The brief is satisfied: canvas size, view, palette limit, outline style, and animation spec.
2. The silhouette is identifiable at 1x in one flat color.
3. No auto-fail from `critique.md` is present.
4. Critique score is 7/10 or higher, with no category below 5.
5. Every pixel is opaque or transparent, and every color is in the palette.
6. Animation, if any, has the right frame count and durations and loops without a pop (see `animation.md`).
7. The file is saved, and it is exported if export was requested.

## Revision loop (max 3 rounds)
- After the first full pass, run the critique (`critique.md`).
- Each round, fix only the top 3 issues by impact, in this order: silhouette > value/light > lines > cleanup > details. Inspect after each fix.
- Re-score after each round. Stop early as soon as Definition of Done holds.
- After round 3, **stop**, even if the score is below 7. Report the final score, the issues still open, and what would fix each one. Don't start round 4 without the requester's approval.
- If the score drops between rounds, revert to the best version before continuing. Use `undo`, or the `duplicate_layer` backup made at the start of each round.

## Report format
```
file: <path>   canvas: WxH   colors: n/limit   frames: n
score: x/10 (per-category in critique.md format)
decisions: light dir, outline style, palette choice
open issues: <list, or "none">
```
