# Core Pixel-Art Rules

Hard rules for every sprite. Each line is checkable. Break a rule only on purpose, and say why in the report.
The numbers are house defaults distilled from the sources in `sources.md`. They are not universal laws; a brief may override them explicitly.

## 1. Intent and clusters
- Place every pixel on purpose. A *cluster* is a group of same-color pixels that touch orthogonally.
- Prefer few, large, clean clusters. Diagonal-only contact is a weak join; don't rely on it to hold a shape together.
- Orphan pixel = a 1-px cluster. Allowed only as a deliberate detail (eye, specular glint, sparkle, rivet). Budget: at most ~1 per 64 px of sprite area.
- No accidental 2x2 blocks inside lines or edges, and no checkerboard noise. Only texture may repeat, and it must repeat as a regular pattern.
- No dithering on sprites of 32 px or smaller. On larger work, dither only big flat areas (sky, ground) or rough materials, and use a regular pattern.

## 2. Canvas, size, proportions
- Use integer scale only (2x, 3x, 4x) with nearest-neighbor. No filters, blur, soft brushes, or resampling.
- Leave a margin of at least 1 px for the outline (2 px if the sprite will animate). Nothing touches the canvas edge by accident.
- Ground characters and props on a consistent baseline row. Feet sit on the same row in every frame.
- Limbs are at least 2 px thick on 32 px and up. Only use 1-px parts for things that really are thin (antenna, string, staff).

| Canvas | Character height | Head : body | Faces | Details that fit |
|---|---|---|---|---|
| 16x16 | 12–15 px | chibi, 2–2.5 heads | eyes 1 px each (or 1x2); no mouth or nose unless it is the identity | 1 signature feature (hair color, hat, weapon). No interior lines. |
| 32x32 | 24–30 px | 2.5–4 heads | eyes 1–2 px wide; mouth optional | outer outline, 1–2 interior separations, hands as 2–3 px blobs, 2–3 accessories |
| 64x64 | 48–60 px | 4–6 heads | eyes with a pupil and a highlight; expression readable | sel-out, interior AA, cloth folds, finger hints, small props |

- The smaller the canvas, the more you exaggerate: bigger head, bigger eyes, bigger weapon. Shape and color carry identity, not line.
- At 16 px, define parts with color blocks (sleeves, hair, boots), not lines.

## 3. Silhouette
- Block the whole subject in one flat color first. It must be identifiable from shape alone, at 1x.
- Use a clear action line. Limbs and props must not hide inside the body mass; open up negative space between arm and torso, and between the legs.
- Make the 1–2 identity features stick out past the body outline (hat brim, ears, blade, tail).
- Side view or 3/4 view reads better than straight front view for action sprites. Pick one camera and keep it.
- Sharp corners read as hard or dangerous; round masses read as soft or friendly. Match the design intent.

## 4. Palette size
| Canvas | Total colors (incl. outline) | Per material ramp |
|---|---|---|
| 16x16 | 4–8 | 2–3 (shadow, base, light) |
| 32x32 | 8–16 | 3–4 |
| 64x64 | 12–24 | 3–5 |
| Scene / 96 px and up | 16–32 shared palette | 3–6 |
- Fewer colors beats more. If two colors are hard to tell apart at 1x, merge them.
- Share colors across ramps: the darkest shade and the outline color should serve several materials.
- Background, if any, uses lower saturation and contrast than the subject.

## 5. Ramps: hue shift and value steps
- A ramp is ordered dark to light. Brightness rises strictly at every step; no two steps share a value.
- Hue-shift every step by 8–20°. Lights move toward warm (yellow/orange). Shadows move toward cool (blue/purple). Straight ramps that only change brightness are out unless the style is deliberately monochrome.
- Exception: yellows can't get warmer, so darken them toward orange-brown and lighten toward pale cream.
- Saturation peaks in the midtones and drops at both ends. Never use near-max saturation and near-max brightness together.
- Make value gaps large enough to read at 1x: about 12–20 points of brightness (HSB 0–100) between neighbours. Gaps can be bigger in the lights than in the darks.
- Avoid pure #000000 and #FFFFFF in the subject. Use a tinted near-black and near-white instead.
- Grayscale test: desaturate. Form and the main shapes must still read.

## 6. Light and shading
- One key light per image. Default to top-left and slightly in front. Write the direction down in the brief and keep it in every frame.
- At most one secondary light (rim or bounce), always dimmer than the key and on the side away from it.
- Shade the form, not the outline. Shadows sit on the side facing away from the light and on the underside; lights sit on the planes facing it.
- Flat planes get one color. Only curved surfaces get a gradient, and it runs along the curvature.
- Keep the terminator (light-to-shadow edge) crisp. Cast shadows are hard-edged and darker than form shadows.
- Specular highlight: small, only on glossy materials, and at most one per object.
- **No pillow shading**: never darken every edge evenly toward the outline with a light center.
- **No banding**: neighbouring tones must not run parallel at equal width, or stack like contour lines along the edge. Vary band widths, or compress the intermediate bands to 1–2 px.
- Detail never breaks form. Squint: 2–3 big light and dark masses must still show.

## 7. Lines and edges
- Lines are 1 px wide and connect only at corners: no doubles and no L-shaped elbows. The exception is an intentional sharp point.
- Straight slopes use identical segment lengths: 1:1, 1:2, 2:1, 1:3, 3:1 and so on. Use a mixed pattern (2,2,3,2,2,3) only if it repeats evenly.
- On curves, segment lengths change monotonically: longest at the flat parts (top, bottom, sides), shortest at the 45° turn. Example: 5,3,2,1,1. Never 3,1,2,1 lumps.
- Check tool output: a line or ellipse that is mathematically correct can still be lumpy. Inspect it and fix the runs by hand.
- Use corners to say what the shape is: a single protruding pixel makes a point, and a missing corner pixel makes it round.

## 8. Outlines
- Choose one outline style per sprite set and keep it.
  - **Full outline**: dark, 1 px, all around. Default for 16 px and for any sprite on a busy background.
  - **Selective (inner lines dropped)**: outer outline only, plus interior lines just where two areas lack value contrast. Default for 32 px.
  - **Sel-out**: each outline pixel takes a darker shade of the ramp it borders. Lighter on the lit side (or none where it meets empty space), darkest on the shadow side. Use it at 32 px and up when shading space allows.
- Outline color: a tinted near-black, or the darkest shade of the bordering ramp. Pure black only in a deliberately bold style.
- Keep the darkest outline where the sprite meets the background on its shadow side; that edge holds the silhouette.
- You may drop the outline where an object rests on or is gripped by another (feet on ground, hand on a hilt).
- Fill 1-px transparent holes trapped inside the sprite, unless the gap is meant to separate two parts.

## 9. Anti-aliasing
- Apply AA by hand only. Use 1–2 intermediate tones whose value sits between the two colors being joined.
- Use AA only on steps of 2 px or longer. Never on 1:1 diagonals or perfectly straight lines.
- AA strip length grows with step length (a 4-px step gets about 2 AA px).
- Never anti-alias the outer silhouette of a game sprite on transparency, because the background is unknown.
- Too much AA reads as blur. If an AA pixel doesn't make the edge read better at 1x, delete it.

## 10. Contrast and readability
- The subject has the highest value contrast in the image. The focal area (usually the face or weapon) gets the strongest light-dark pair.
- Adjacent areas need a clear difference in value, not just hue. If they don't have one, add an interior line or change a value.
- Check at 1x and at 4x, on both a dark and a light background, and flipped horizontally. All four views must read.
