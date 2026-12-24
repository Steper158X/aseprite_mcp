# Workflow: Brief to Done

Work in passes from big to small, and look at the image after every pass. Never draw blind for more than one pass.

## Tools (Aseprite MCP)
| Need | Tool |
|---|---|
| Canvas, sprites | `new_sprite`, `get_sprite_info`, `resize_sprite`, `crop_sprite`, `save_sprite` |
| Palette | `set_palette`, `get_palette`, `set_palette_color` |
| Layers | `add_layer`, `set_layer_props` (visibility/opacity), `duplicate_layer`, `scene_layers` |
| Drawing | `draw_pixel_art` (ASCII rows plus char-to-hex map, one undo step), `draw_pixels`, `draw_line`, `draw_rect`, `draw_ellipse`, `fill_area`, `clear`, `undo`/`redo` |
| Looking | `get_screenshot` (nearest-neighbor PNG; omit `rect` to fit the whole sprite, pass `rect` to crop and zoom that region toward `maxSize`, default long side 1024, optional `grid`), `get_ascii` (pass `rect`; max 16384 cells), `get_pixels` (raw hex grid, max 256x256) |
| Check | `validate_sprite` (pass `rect` for a chunk; `tileable` for edge wrap; `scene` for a looser color budget), `draw_ascii` (paints a `get_ascii` grid; `.` erases) |
| Tiles and effects | `preview_tiled` (3x3 of a cel or region in the screenshot), `generate_particles` |
| Optional | `run_lua` (only if `ASEPRITE_MCP_ALLOW_LUA=1`), useful for custom checks |
| Animation | `add_frame`, `set_frame_duration`, `add_tag`, `link_cels`, `export_spritesheet` (see `animation.md`) |

`sprite`, `palette`, `layer`, `draw`, `frame`, and `cel` group those calls. Pass `action` (for example `draw` action `pixel-art`). Most clients list only the grouped tools: `draw_rect` in these rules is `draw` action `rect`, and `add_layer` is `layer` action `add`.

**Inspect** means three looks: (1) `get_screenshot` at 1x scale for readability, (2) `get_screenshot` at 4–8x (`scale`, or `rect` zoom, or the default 1024px `maxSize`) for pixel-level faults, (3) `get_ascii` with `rect` (or `get_pixels`, max 256x256) to count colors and find orphans, doubles and jaggies by coordinate.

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
- Build ramps first (core.md §5), then call `set_palette`. Draw only with palette colors from here on.
- Inspect: put the ramps on a scratch layer and screenshot them. Check monotonic value, hue shift, and that no two swatches look alike. Delete the scratch layer.

## Step 2: Silhouette
- On layer `silhouette`, draw the whole subject in one mid color with `draw_pixel_art`. Plan proportions using the core.md §2 table.
- Inspect at 1x. Can you name the subject and the pose from shape alone? Are the identity features outside the body mass? Is the baseline right, with margins of at least 1 px?
- Fix the shape now. Shape problems get more expensive at every later step.

## Step 3: Flat base colors
- Add layer `base` and fill each material with its base (mid) tone. Hide `silhouette`.
- Inspect: every part has a clear value difference from its neighbours (grayscale or squint check). Color count is within budget.

## Step 4: Shading
- Fix the light direction from the brief. Lay the shadow shapes first, then the lights, then at most one specular per glossy object.
- Inspect at 4–8x for pillow shading, banding, soft gradients on flat planes, and noise. Inspect at 1x: do 2–3 big value masses read?

## Step 5: Outline
- Apply the outline style chosen in the brief (core.md §8): 1 px, connected only at corners.
- Clean every line: identical segment runs on slopes, monotonic runs on curves, intentional points at the tips.
- Inspect at 4–8x plus `get_ascii`. List any doubles, L-corners and broken runs by coordinate, and fix them.

## Step 6: Details and AA
- Add details only where the canvas size allows (core.md §2). Eyes and the focal area come first.
- Add interior AA only where it improves a 2-px-or-longer step. Never on the outer edge.

## Step 7: Check and cleanup
- Run `validate_sprite` (pass `rect` on a canvas `get_pixels` cannot read in one block):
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

---

## Scene workflow (see rules://landscape)
1. **Brief additions:** canvas (default 320x180), view or projection, time of day, focal point and its thirds position, horizon row, parallax yes/no (layer count and speeds), tile size if tiled.
2. **Palette:** build one scene palette for the time of day, then `set_palette`.
3. **Layers:** `scene_layers` back to front: `sky`, `far`, `mid`, `play`, `fg`, `fx`, plus a hidden `guides` layer (horizon, thirds, 2:1 ruler or vanishing point). Hide `guides` with `set_layer_props`.
4. **Value block-in:** `draw_rect`/`fill_area` flat shapes for each plane. Take a 1x screenshot and check the focal point, horizon and depth stepping before adding any texture.
5. **Render far to near.** Far planes stay flat; texture only the mid and foreground. Inspect each plane at 4x with the others hidden (`set_layer_props`). Pass `rect` to `get_screenshot` when the plane is larger than the view.
6. **Tiles:** draw the master tile on its own small sprite. Test it with `preview_tiled` (3x3 in the screenshot) and `validate_sprite` with `tileable`. Fix the seams and re-test.
7. **Parallax loop:** loop width with many divisors; frames = width; integer px/frame for each layer. Move layers per frame (with `run_lua` when enabled, or by redrawing with offsets), then `set_frame_duration` and `add_tag`.
8. **Check:** landscape.md §14 checklist, then score with the scene rubric. Same 3-round revision limit.

## Hi-detail workflow (see rules://hi-detail)
1. **Brief additions:** subject, focal area, materials list, color budget (hi-detail §3), background fixed or transparent.
2. **Layers:** `sketch`, then one layer per part (`body`, `cloth`, `hair`, `face`, `hands`, `props`, `bg`, `fx`). `scene_layers` can create that list in one call.
3. **Sketch:** wireframe or color-coded dummy. Lock proportions using the face and body checks; 1x screenshot.
4. **Flats:** fill big areas with base colors only. Check values in grayscale.
5. **Light blocks:** big shadow shapes and lights per part. Then a zoom-out check (hi-detail §9).
6. **Materials:** render each material by its rules, focal area first. Take a 1x screenshot about every 10 drawing calls **(est.)**.
7. **Details and AA:** eyes, hands, highlights, interior AA. Use regular dither only where §4 allows.
8. **Check:** `validate_sprite` and `get_ascii` with `rect`, in chunks. `get_pixels` is still limited to 256x256, so raw hex dumps stay in blocks. Score with the hi-detail rubric. Same 3-round limit.

## Effects workflow (see rules://effects)
1. **Brief additions:** effect type, scene size, loop or one-shot, wrap size, frames and ms, depth layers, wind direction.
2. **Plan the arithmetic before drawing:** wrap distance, loop frames, px/frame for each layer (non-simple ratios), stagger offsets.
3. **Layers:** `generate_particles` creates `fx-far`, `fx-mid`, and `fx-near` (pass `layer` to change the prefix). Add `fx-front` above the subject when needed. Never draw on art layers.
4. **Frame 1:** `generate_particles` places the loop from a preset or a custom glyph (count, depth, angle, speed, wind, gravity, spawn, frames, duration, seed). Check `get_ascii` for lines, lanes and clumps, then edit by hand with `draw_pixels`/`draw_ascii`.
5. **Frames 2..N:** the generator advances each particle, wraps the canvas edges, and lands the last frame on the first. Animate one particle's whole life by hand when the preset is not enough (`add_frame`, then move it).
6. **Timing:** `generate_particles` sets `durationMs` on each effect frame; `add_tag` (loop: `forward`; one-shot: its own tag).
7. **Check:** `get_screenshot` every frame (pass `rect` to zoom); `preview_tiled` if it wraps; `validate_sprite` for alpha other than 0 or 255. Score with the effects rubric. Same 3-round limit.
