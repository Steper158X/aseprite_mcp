# Sources Consulted (reading list, not credits)

All rules in this folder are written in our own words. These are the pages actually opened while researching (Nov 2026).

## Slynyrd (Raymond Schlitter), Pixelblog
- https://www.slynyrd.com/pixelblog-catalogue: index of all 64 Pixelblog posts; good map for deeper topics (top-down, isometric, animation).
- https://www.slynyrd.com/blog/2018/1/10/pixelblog-1-color-palettes: HSB ramps, positive hue shift (warmer when brighter, ~20° per step max), saturation peaking mid-ramp.
- https://www.slynyrd.com/blog/2018/5/16/pixelblog-5-back-to-basics: deliberate pixel placement, clusters, integer-only scaling, no auto anti-aliasing.
- https://www.slynyrd.com/blog/2018/6/15/pixelblog-6-light-and-shadow: set the light source first; light from above or top-left/right; shadow hardness and atmosphere.
- https://www.slynyrd.com/blog/2018/8/19/pixelblog-8-intro-to-animation: keyframes vs in-betweens, 3/4/6/8-frame runs, 80 ms vs 160 ms retiming, too many frames sap energy.
- https://www.slynyrd.com/blog/2023/11/26/pixelblog-47-tiny-pixels: 8x8 and tiny sprites; less detail invites imagination; 1-px moves are enough at tiny sizes.

## Pedro Medeiros (Saint11)
- https://saint11.art/blog/pixel-art-tutorials/: index of the 512x512 tutorial cards. Cards viewed (image text read from the GIFs at https://saint11.art/img/pixel-tutorials/<name>.gif):
  - Shading: hue shifting, band compression, flat faces solid, terminator and bounce light, hard projected and soft self shadow.
  - Outlines: outlines cost space at low res; inner borders can be lighter; selective outlining; pixel-perfect cleanup; sharp edges via corners.
  - Fundamentals 1 and 2: few big clusters, orphan pixels as noise, diagonal joins weak, avoid dither; even line steps, curve step rules, bad corners, accidental squares.
  - Silhouette (Character Design 1): silhouette first; strong distinctive elements; sharp shapes read as danger.
  - Walk: 6 vs 12 frames; contact/down/passing/up; arms opposite legs; planted leg moves back.
  - Run Cycle (simple): 8/16 frames built from 4 keys; lean, highest and lowest positions.
  - Character Idle: 2/3/6-frame idles, mass constant, secondary motion lag, <1-px movement, horizontal compensation.
  - Attack: 3 attack frames plus 4 recovery; no anticipation on player attacks (input lag); bounce past idle.
  - Squash and Stretch: mass never changes; preparation squashes opposite to the action; rigid materials deform less.
  - Jump: up vs forward variants; invert bridge frame; avoid anticipation for player control; squash on contact.
  - Impact: anticipation and payoff, cut in-between frames, motion blur, freeze one frame before impact.
  - Seamless Looping: last frame flows into first; layered loops of different lengths; don't start all loops on the same frame.
- https://saint11.art/pixel_articles/: index of the beginner article series.
- https://saint11.art/pixel_art_articles/article4: basic shading glossary (terminator, projected shadow, rim/bounce), flat faces uniform, pillow shading and soft faces as mistakes.
- https://saint11.art/pixel_art_articles/article5: anti-alias only on steps ≥2 px, AA length proportional to step, no AA on 45° or straight lines, banding and band compression.

## Lospec
- https://lospec.com/pixel-art-tutorials: tutorial directory (used to find topic-specific guides).
- https://lospec.com/articles/pixel-art-outlines: 1-px outlines connect only diagonally; identical segments on diagonals; curve segment ordering; outline only the outside; drop the outline at contact points.
- https://lospec.com/pixel-art-tutorials/tags/antialiasing: list of AA tutorials (includes MortMort's basic AA).

## MortMort
- https://videodb.org/3-pixelart-techniquescommon-mistakes-doubles-jaggies-outline-tutorial-for-beginners/gW1G_FLsuEs: transcript of "3 PixelArt Techniques/Common Mistakes": doubles, jaggy curves (monotonic run lengths), sharp vs round corners, fill 1-px holes.
- https://stevelilleyschool.blogspot.com/2019/05/pixel-art-techniques-and-common-mistakes.html: short summary of the same video.

## AdamCYounis
- https://stevelilley.com/2021/02/20/designing-pixel-art-color-palettes-in-aseprite-by-adamcyounis/: detailed notes on his "Pixel Art Class – Palettes & Colour" video. Shared saturation (~50–60%); shift toward yellow when lighter and blue when darker; yellows shift to brown; desaturate the ramp ends; prune near-duplicates. (Secondary source; the video itself was not watched.)

## Derek Yu
- https://www.derekyu.com/makegames/pixelart.html: jaggies, single light source, form and volume, AA (never on the outer edge of game sprites), selout, dithering and banding, flip and desaturate checks, 32x32 trade-offs (color over line, chibi proportions).
- https://www.derekyu.com/makegames/pixelart2.html: too many similar colors, naive coloring, pillow shading, "chunky pixels" rule (avoid 1-px-thin limbs).

## Aseprite / project
- https://www.aseprite.org/docs/animation/ and https://www.aseprite.org/docs/frame-duration/: timeline workflow, tags, per-frame duration.
- https://raw.githubusercontent.com/aseprite/aseprite/main/src/doc/sprite.cpp: confirms the default frame duration of 100 ms.
- https://github.com/Steper158X/aseprite_mcp (README and `src/tools/*.ts`): actual MCP tool names (`draw_pixel_art`, `get_screenshot`, `get_pixels`, `set_frame_duration`, `add_tag`, `undo`, etc.).

## Added for landscape.md, hi-detail.md, effects.md (Nov 2026)
### Slynyrd
- https://www.slynyrd.com/blog/2018/11/16/pixelblog-11-landscape-pixeling: clouds, atmospheric perspective (far = hazier, less saturated, fewer colors, nearer the horizon), sky color sets the mood.
- https://www.slynyrd.com/blog/2019/11/12/pixelblog-23-parallax-scrolling: whole-pixel scroll; loop frames = canvas width; speeds divide the width; farthest layer at 1 px/frame; avoid going slower; balanced layers hide repeats.
- https://www.slynyrd.com/blog/2018/10/12/pixelblog-10-water-in-motion: sine-wave motion, waterfall mouth/flow/splash, reflections as a flipped, slightly shortened image with highlights.
- https://www.slynyrd.com/blog/2018/2/15/pixelblog-2-texture: texture principles (simplify, repeat, balance, contrast, no orphans), free-form and modular foliage, clouds, bricks without outlines.
- https://www.slynyrd.com/blog/2022/11/28/pixelblog-41-isometric-pixel-art: 2:1 lines (~26.5°), cube styles and tiling, even tile dimensions, 2:1 ruler layer, part-by-part layers.
- https://www.slynyrd.com/blog/2018/4/12/pixelblog-4-graphical-projection-part-2: isometric basics, define rules early, grid or ruler.
- https://www.slynyrd.com/blog/2019/8/27/pixelblog-20-top-down-tiles: 16x16 tiles; balance visual weight; clusters crossing edges; few colors; negative space; mirroring; Aseprite Tiled Mode; >32 px is overkill.
- https://www.slynyrd.com/blog/2021/7/16/pixelblog-33-wind-effects: swirls and dust; flag flow points 12 px apart at 2 px/frame (6-frame loop); foliage waving at 0.2 s/frame; falling 2x2 leaf at 1 px/frame with flip; 4-frame rustle.
- https://www.slynyrd.com/blog/2020/7/28/pixelblog-29-anime-faces-and-hair: feature placement; hair from cowlick flow lines, then a single-color blob, then shadows and highlights.
- https://www.slynyrd.com/blog/2019/5/21/pixelblog-17-human-anatomy: 6-head model; wireframe → rough shapes → final form; facial proportion checks.
- https://www.slynyrd.com/blog/2024/3/25/pixelblog-49-realistic-human-anatomy: 8-head model sizes (29x96 vs 29x78 px), color-coded dummy before detail.

### Saint11 cards viewed (https://saint11.art/img/pixel-tutorials/<name>.gif)
- Parallax: scroll factor per layer, foreground >1, UI 0; close = saturated, contrasty, bright; far = paler, colder, fewer details, fades to the sky color.
- Water: 2-layer water, ripples move ≤1 px, one chunk per ripple, bubbles with random horizontal motion.
- Vegetation 1 and 2: silhouette first, volume light, low color count, detailed borders with calm interiors, leaf pattern, no orphans or noise, think in layers.
- Tiles: master tile, 50% offset, edge tiles, variation only in the center.
- Isometric: 2:1 grid, verticals straight, carving from cuboids.
- Clouds: spheres on a flat base, flat base color, hue-shifted shadows, low contrast, far faded.
- Rock Formations: silhouette, then shadows, then highlights; avoid orphans, noise and too many colors.
- Illumination Techniques: key/fill/rim, backlight, background contrast.
- Fire: flame waves, new wave every 2–3 frames, fastest in the middle, bright at the bottom, embers flicker.
- Smoke Effect: animate one particle at a time, contrast frame, don't break shapes into noise.
- Wind: dust and particles show wind; spinning disks; ring guide for loops.
- Explosions: flash, blast, fire, smoke layers; at least 4 frames; fire fades fast, smoke slow.
- Metals: high reflectivity, back light, lights colder and less saturated, darks warmer; parallel light/shadow lines.
- Fabric/Flags: sine-wave motion, few folds, soft shadows with no highlights, parallel folds under tension, perpendicular folds when slack.
- Wood: medium base, avoid pillow shading, bark lit as one shape, contrast at intersections.
- Portraits: colored-line sketch, flats, light blocks, details and AA.
- Shine; <1 Pixel Movement (Subpixel); Animation Planning.

### Others
- https://pixelart.school/learn/pixel-art-perspective: one-point and isometric rules, clean ratios 1:3 to 3:1, one projection per artwork, aerial perspective.
- https://pixelart.school/learn/pixel-art-parallax: example layer speeds 4/3/2/1 px per frame, frames = canvas width, 50 ms per frame.
- https://notkey.studio/en/tutorials/choosing-the-right-render-resolution-for-a-pixel-art-game/: integer-scale table (320x180 → x6/x8/x12), a 16-px sprite is ~5% of 320 px width.
- https://gridwright.store/blog/seamless-weather-2d-games-rain-snow-fog: weather seams in space and time, avoid 1:2 speed ratios, uneven offsets and phases, scroll along the wind angle, whole-number scale for 1-px rain.

## Deliberately not used
- Search results surfaced pixeli.pebbly.space (the with-pebbly rule set). It was not opened, and its content and numbers were not used.

## Note on our own heuristics
These numbers are our synthesis, not quoted from any single source (the new files also mark them inline with **(est.)**): palette budgets per canvas size, the character-size table, orphan budget, ±10% volume tolerance, AA strip ratio wording, frame-count/ms table ranges beyond the Slynyrd/Saint11 examples, and the critique weights and anchors. Adjust them after real test runs.
