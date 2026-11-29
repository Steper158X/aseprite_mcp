# Landscape and Scene Rules

For backgrounds, scenes, environments and tiles. `core.md` still applies; this file adds scene-level rules.
Numbers marked **(est.)** are our own estimates; all others trace to `sources.md`.
Tools: `scene_layers` builds the plane stack. `get_screenshot` fits the whole scene, or pass `rect` to crop and zoom a region. `validate_sprite` with `tileable` checks that opposite edges match. `preview_tiled` repeats a cel or region 3x3 in the screenshot. `get_pixels` is still max 256x256, so large scenes are read in blocks.

## 1. Canvas size
| Canvas | 1080p | 1440p | 4K | Use |
|---|---|---|---|---|
| 160x90 | x12 | x16 | x24 | tiny vignette, icon scene |
| 256x144 | x7.5 ✗ | x10 | x15 | avoid if 1080p matters |
| 320x180 | x6 | x8 | x12 | **default** game screen / scene |
| 384x216 | x5 | x6.67 ✗ | x10 | wider view, 1440p breaks |
| 480x270 | x4 | x5.33 ✗ | x8 | detailed scene, 1440p breaks |
| 640x360 | x3 | x4 | x6 | large, detail-heavy scene |
- Default to 16:9 at 320x180. Pick another size only if the brief requires it, and use integer scaling only (✗ = non-integer).
- Standalone illustrations can use any size; 96–256 px per side is a comfortable range.
- Set element scale against the hero sprite: a 16-px character is about 5% of 320 px of width. Doors are about 1.3–1.5x character height, trees 2–5x, and houses 3–6x **(est.)**.

## 2. Composition
- Choose one focal point and place it near a rule-of-thirds intersection: x≈W/3 or 2W/3, y≈H/3 or 2H/3. On 320x180 that is near (107,60), (213,60), (107,120) or (213,120).
- Keep the horizon off-center: about H/3 for a sky-dominant scene and about 2H/3 for a ground-dominant one. Never put it exactly at H/2 **(est.)**.
- Give the focal point the strongest value contrast and the most saturated accent. Everything else is quieter.
- Use leading lines (paths, rivers, fences, ridgelines, light shafts) that point toward the focal point. None should run straight out of the frame corner.
- Leave quiet areas: at least 30% of the canvas should be low-detail rest area (sky, flat ground, water) **(est.)**.
- Overlap shapes to show depth. Avoid tangents, where two edges just touch.
- For a game background, keep the play band (where sprites move) the lowest in contrast and detail, so sprites read on top of it.

## 3. Depth layers and atmospheric perspective
- Use at least 3 planes: foreground, midground, background. Add a sky plane as well.
- From near to far, step each plane down: lower saturation, lower contrast, fewer colors, less detail, and hue shifted toward the sky/haze color. In daylight, far planes also get lighter.
- Per plane **(est.)**: background uses 2–3 colors and flat silhouettes; midground uses 3–4 colors per material; foreground uses full ramps.
- The farther away an object is, the closer it sits to the horizon line and the smaller it is.
- Foreground framing elements (branches, rocks at the edge) may be dark silhouettes. Keep them under ~15% of the canvas **(est.)**.

## 4. Parallax (games and animated loops)
- Use 3–5 scrolling layers, plus an optional foreground layer that scrolls faster than the camera **(est.)**.
- Scroll at whole pixels per frame. Farthest layer: 1 px/frame. Each nearer layer: the next integer rate (1, 2, 3, 4…). Avoid speeds below 1 px/frame, which look jittery.
- For a self-looping animation, frames in the loop = loop width in px. Each layer's speed must divide the loop width, and the layer repeats speed-many times across it. Prefer widths with many divisors: 96, 192, 240, 320, 480.
- Each layer tiles horizontally: its leftmost and rightmost columns must join seamlessly. `validate_sprite` with `tileable` flags a column or row that does not match.
- Balance each layer's detail so no single landmark makes the repeat obvious.
- Engine scroll factor: sky about 0–0.1, far about 0.2–0.4, mid about 0.5–0.7, play layer 1.0, foreground 1.2–1.5 **(est.)**. UI uses 0.

## 5. Sky, gradients, clouds
- Sky ramp: 3–6 bands from zenith to horizon. The color moves toward the light-source hue near the horizon.
- Hard sky bands are acceptable only if the bands are horizontal, of unequal height, and wide enough to read as a style choice. Never make them parallel to object outlines.
- Dither only at band boundaries in large sky or water areas: use a regular pattern 2–4 rows tall **(est.)**. Never dither near the focal point or on small objects.
- Build clouds as clusters of spheres on a flat base. Light the tops, give the base one flat color, and hue-shift the shadows. Keep cloud contrast low.
- Near clouds get more contrast; far clouds fade toward the sky. A sun behind a cloud gives it a bright rim.
- Use only a few cluster shapes per cloud. Clouds must not get noisy.

## 6. Water and reflections
- To reflect, flip the object around its contact line. Shorten it slightly and drop 1–2 value steps and some saturation **(est.)**. Add horizontal highlight streaks.
- Break up the reflection with horizontal gaps or 1-px row offsets that grow with distance from the shore.
- Use horizontal surface marks only. Make them shorter and denser toward the horizon and longer near the viewer **(est.)**.
- Water takes on the sky color. Light patches line up with bright sky or clouds.
- Animated water: move ripples 1 px at most per frame. Each ripple is one cluster; don't split it into fragments.

## 7. Trees, foliage, grass
- Draw the tree silhouette first. It must read as that species with no internal detail.
- Build the canopy from 3–7 overlapping leaf masses (spheres), not single leaves. Shade each mass for volume: light top, shadow underneath.
- Give canopy edges more detail; keep interior areas calm. Use one repeated leaf-cluster shape per species.
- A tree uses 3–5 colors. Light green covers about half the lit canopy; shadows go cool, lights go warm.
- Grass: mix flat patches with textured patches of varying density. Don't texture every pixel. Add an occasional accent (flowers) at under 5% of the area **(est.)**.
- Sprinkle detail in clusters with breathing room. No random single dots.

## 8. Rocks, mountains, ground
- Rocks: silhouette, then base shadow, then 1–2 shadow layers, then highlights. Keep large clean planes and avoid noisy cracks.
- Treat rock planes as faces (core.md §6): one color per plane, crisp terminators.
- Mountains: draw ridge lines at clean slopes, with lit faces toward the light. Far ranges are flat silhouettes in haze colors.
- Ground: give the base one value, with texture concentrated near edges and transitions.

## 9. Buildings and perspective
- Use one projection per scene. Never mix iso and oblique props.
- **Isometric:** use only 2:1 ground lines (2 px across, 1 down) and vertical verticals. Use even tile dimensions. Keep a 2:1 ruler layer and count pixels.
- **Oblique / side view:** flat front; depth at 1:1 (45°), at half length for cabinet style.
- **One-point:** verticals stay vertical and horizontals stay horizontal. Only receding lines go to the single vanishing point on the horizon. Snap each receding line to the nearest clean slope (1:1, 2:1, 3:1…).
- Buildings: block in the masses before windows. Repeat window and brick clusters, leave large areas implied, and never outline every brick.

## 10. Time of day (one shared scene palette)
| Time | Key light | Sky | Shadows | Contrast **(est.)** |
|---|---|---|---|---|
| Morning | low, warm-yellow, from the side | pale blue to peach | long, blue-violet | medium |
| Noon | high, near-white, top | saturated blue | short, under objects, blue | high |
| Evening | low, orange-red | orange to purple | long, purple | high and warm |
| Night | moon (cool) or artificial (warm) | deep blue-violet, never pure black | low-value blue | low overall, high at light sources |
- Choose the time first. Every ramp in the scene shifts toward the key-light hue in its lights and toward the shadow hue in its darks.
- Use one scene palette for everything, including sprites placed in it. Don't use a separate ad-hoc palette per object.
- Scene color budget: 16–24 colors for 160–320 px wide scenes and 24–32 for 480–640 px **(est.)**. Each material gets a 3–5 step ramp, sharing darks across materials.
- Night: light sources get the highest value in the image and a small falloff halo of 1–2 tones. Make the halo from palette tones, not opacity.

## 11. Texture without noise
- Simplify texture into a few repeated cluster shapes, distributed unevenly but in balance.
- Leave textured areas next to plain ones. A busy texture must not border another busy texture.
- No orphan pixels unless they belong clearly to a texture pattern.
- Use fewer colors in textures. High-contrast texture colors read as noise.

## 12. Tiles
- Tile size is 16x16 by default, 8x8 for tiny styles, and 32x32 at most.
- Make a full master tile first. Shift it by half its width and height (50%), fix the center seams, then shift it back.
- Spread visual weight evenly. Clusters may cross the edges and wrap around. No single dominant feature.
- Edge, corner and connection tiles must match the master's texture scale. Variants change only the tile interior.
- Mirroring is fine for variants. Test the 3x3 with `preview_tiled`, and an 8x4 repeat on a scratch sprite, and check for visible grid repeats **(est.)**.

## 13. Don'ts
- Equal-thirds splits, a centered horizon, or symmetric layouts without intent.
- Full-saturation, full-contrast background layers that compete with the play band.
- Noise texture over every surface; outlined bricks or leaves.
- Straight-ramp skies, or banding parallel to object edges.
- Semi-transparent haze. Use opaque palette tones instead.
- Mixed perspective, mixed pixel scale, or rotated or scaled assets with resampling artifacts.
- Pure #000000 night skies or shadows.

## 14. Scene review checklist
1. Canvas size is from §1 (or the brief) and every scale factor is an integer.
2. One focal point, at a thirds point, with the highest contrast.
3. Horizon off-center; leading lines point to the focal point.
4. 3 or more planes, each stepping down in contrast and saturation and toward the sky hue.
5. One light direction and one time of day; every material matches it.
6. Color count within budget, using one shared palette.
7. Quiet areas cover ≥30% of the canvas **(est.)**; no noise texture.
8. One projection; clean slopes; verticals vertical.
9. Tiles and parallax layers wrap seamlessly (`validate_sprite` with `tileable`, then `preview_tiled`). Loop frames = loop width, and every layer speed divides that width.
10. Sprites placed on the play band remain readable at 1x.
