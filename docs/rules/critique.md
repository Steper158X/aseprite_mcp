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
