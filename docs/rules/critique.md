# Critique Checklist (for the critic agent)

Judge only what you can see. First get: a 1x screenshot, a 4–8x screenshot, a pixel dump (ASCII view or `get_pixels`), the palette (`get_palette`), sprite info (`get_sprite_info`) and the brief. For animation, get a screenshot of every frame and the frame durations.
Cite every fault with coordinates `(x,y)` or a frame number. Don't critique style choices the brief allowed (for example, a black outline if it asked for one).

## Auto-fail (overall score capped at 3, listed first in the output)
- Canvas size, view or subject doesn't match the brief.
- The subject can't be identified at 1x from its silhouette.
- Semi-transparent pixels (alpha other than 0 or 255), blur, or resampling artifacts, unless the brief asked for them.
- Color count exceeds the brief or palette limit, or any pixel uses a color outside the palette.
- The sprite is clipped by the canvas edge unintentionally, or stray pixels sit far outside the silhouette.
- The background isn't transparent when transparency was required.
- Animation: wrong frame count, missing tags requested in the brief, or a visible pop at the loop seam.

## Categories (score each 1–10)
| # | Category | Weight | Check |
|---|---|---|---|
| S | Silhouette | 20% | Reads in one flat color; clear pose and action line; identity features outside the mass; negative space open |
| P | Palette | 15% | Within budget; ramps rise monotonically in value; hue shift (cool shadows, warm lights); no near-duplicate colors; saturation controlled |
| L | Light and shading | 20% | One consistent light; form shading; flat planes flat; no pillow shading, banding or soft faces; 2–3 big value masses |
| Q | Line quality | 15% | 1 px; corner-connected; even slope runs; monotonic curves; intentional points; outline style consistent |
| C | Cleanliness | 10% | No unintended orphans, doubles, 2x2 blobs, noise or holes; AA only where it helps, never on the outer edge |
| R | Readability at 1x | 20% | Focal point clear; adjacent parts separated by value; works on dark and light backgrounds and when flipped |
| A | Animation (if any) | replaces 10% from S and 10% from L | Strong keys; timing; conserved volume; fixed anchor; secondary lag; no boiling; clean seam |

Overall = weighted average, rounded to the nearest 0.5. If any category is ≤3, the overall is capped at 5.

## Score anchors (apply per category and overall)
- **3, broken**: the main idea fails. The shape is unreadable, there are many colors with no ramp logic, the light is random or pillow-shaded, lines are doubled and jagged everywhere, or the animation jitters or boils.
- **5, works but amateur**: readable, but with obvious faults. Some pillow shading or banding, inconsistent line runs, a handful of stray pixels, one or two ramps that are straight or muddy, or stiff keys with even timing.
- **7, solid and shippable**: clear silhouette and consistent light. Ramps are hue-shifted, lines are mostly clean (≤3 minor jaggies), and only intentional orphans remain. Readable at 1x. Animation has good keys and timing, with minor volume drift at most.
- **9, expert**: every pixel earns its place. Economical palette; striking silhouette; crisp form with controlled AA. Selective outline and sel-out used with judgement. Animation has weight, overlap and an invisible seam. Fixes would be matters of taste.
- 1–2, 4, 6, 8 and 10 are interpolations. Give a 10 only when no fix is possible.

## Output format (strict)
```
AUTO-FAIL: none | <list>
SCORES: S=_ P=_ L=_ Q=_ C=_ R=_ [A=_]  OVERALL=_/10
TOP FIXES (max 3, highest impact first):
1. [category] <problem> at <coords/frame> -> <concrete fix>
2. ...
3. ...
MINOR (optional, max 5 one-liners):
- ...
VERDICT: DONE (overall >= 7, no category < 5, no auto-fail) | REVISE | STOP (round 3 reached)
```
- Every fix must be actionable by an agent: say what to change, where, and to which palette color or shape.
- Don't propose a fix that breaks another rule in `core.md`.

---

## Which rubric to use
- **Sprite rubric (above):** a single character, prop or icon, 64 px or under on its longest side.
- **Scene rubric:** a background, environment, tileset or any image with a horizon or 2+ depth planes.
- **Hi-detail rubric:** a single subject 128 px or more (portrait, illustration, large sprite). A scene always uses the Scene rubric. If it contains a hi-detail subject, replace its TX score with the average of hi-detail M and D.
- **Effects rubric:** an image whose main deliverable is an effect or particle animation. If effects are added to a scene or sprite, score that piece with its own rubric and add the X row, which replaces 10% taken from its largest category.
- Auto-fail conditions above apply to every rubric.

## Scene rubric (landscape.md)
| # | Category | Weight | Check |
|---|---|---|---|
| CO | Composition | 20% | One focal point near a thirds point; off-center horizon; leading lines; quiet areas ≥30% |
| DE | Depth | 20% | 3+ planes; contrast, saturation and detail step down with distance; far planes shift toward the sky hue |
| LI | Light and time of day | 15% | One key light; every material matches the time of day; shadows have consistent direction and hue |
| PA | Palette | 15% | One shared palette within budget; ramps disciplined; no near-duplicates |
| TX | Texture and cleanliness | 15% | Simplified repeated clusters; no noise or speckle; no orphans; busy areas beside quiet ones |
| PR | Perspective and tiling | 15% | One projection; clean slopes (2:1 iso); tiles and parallax wrap seamlessly; whole-pixel scroll |
- Scene auto-fail (cap 3): mixed projections; a visible tile seam or loop pop; a non-integer canvas scale when integer scale was required.
- Anchors: **3** flat, with no depth or focal point and noisy texture. **5** depth present but uneven, with a weak focal point or some noise. **7** clear planes, a focal point, consistent light, clean tiles. **9** strong mood and depth with an economical palette; everything supports the focal point.

## Hi-detail rubric (hi-detail.md)
| # | Category | Weight | Check |
|---|---|---|---|
| S | Silhouette and gesture | 15% | Reads at 1x and as a thumbnail; anatomy and proportion pass the core checks |
| L | Light and form | 20% | One light; big value masses survive the detail; no pillow shading or banding |
| M | Materials | 20% | Metal, cloth, hair, skin, wood and stone each follow their rules and are distinguishable at 1x |
| D | Detail hierarchy and clusters | 20% | Focal area has the most detail; rest areas present; clusters large and clean; orphan budget respected |
| P | Palette and AA | 15% | Within budget; monotonic hue-shifted ramps; AA interior only (outer only on a known background); dither regular and sparse |
| F | Faces and hands (if present; otherwise split its weight between L and D) | 10% | Proportion checks; eyes are the focal point; hands blocked as a mass, fingers ≥2 px |
- Hi-detail auto-fail (cap 3): photo-like gradients with no ramp structure, filter blur, or individual pixels no longer visible at the target scale.
- Anchors: **3** noisy or photo-like, mush at 1x. **5** good forms but detail is uniform or noisy, some materials alike. **7** clear hierarchy, distinct materials, clean clusters. **9** every area intentional; striking at 1x and rewarding up close.

## Effects rubric (effects.md)
| # | Category | Weight | Check |
|---|---|---|---|
| MO | Motion | 25% | Whole-pixel steps; consistent speed per layer; believable arcs, gravity, drift; wind consistent |
| LO | Loop and wrap | 20% | No seam at the loop end or the canvas edges; staggered starts; no visible repeat within 3 plays |
| DP | Depth | 15% | Near particles bigger, faster and brighter; far ones smaller, slower and paler; layers don't sync |
| SH | Shape and cleanliness | 15% | Particles keep readable shapes; fade by palette steps or shrinking; no speckle noise |
| CL | Color and integration | 15% | Scene palette; emitters brightest; no unwanted alpha; doesn't hide the subject |
| TI | Timing | 10% | Frame counts and ms match effects.md or the brief; one-shots end cleanly |
- Effects auto-fail (cap 3): a loop pop or edge seam; particles on art layers; semi-transparency the brief didn't allow.
- Anchors: **3** jittery, synchronized, or seams visible. **5** moves correctly but flat (no depth) or obviously repeating. **7** layered depth, clean loop, consistent wind. **9** natural, non-repeating feel; perfectly integrated with the scene's light.
- X row (when added to another rubric): score MO, LO and CL together as one 1–10 value.

## Output format for scene, hi-detail and effects
Same strict format as the sprite rubric. Replace the `SCORES:` line with that rubric's category codes, for example `SCORES: CO=_ DE=_ LI=_ PA=_ TX=_ PR=_ OVERALL=_/10`, and add `RUBRIC: sprite|scene|hi-detail|effects` as the first line.
