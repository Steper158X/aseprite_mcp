# High-Detail Pixel Art (128 px and up)

For illustrations, portraits, large sprites and "HD" pixel art. `core.md` still applies; this file loosens some limits and adds discipline for scale.
Numbers marked **(est.)** are our own estimates; all others trace to `sources.md`.

## 1. Is high detail justified?
- Use the smallest canvas that carries the idea. Go to 128 px or more only when the brief needs readable faces, hands, materials or a full scene.
- The pixel grid must stay visible at the target display size. If no individual pixel can be seen at the final scale, the image is too large to count as pixel art.
- Detail must still be placed by hand. More pixels means more decisions, not automation: no filters, soft brushes, blur or gradient tools.

## 2. Clusters at scale
- Build from large, simple clusters first. Detail is added inside them, never as scattered pixels.
- Minimum cluster size for a form-defining shape: 3x3 px at 128 px, 4x4 px at 256 px **(est.)**. Exceptions are deliberate accents such as glints, pupils and rivets.
- Orphan budget stays strict: about 1 orphan per 256 px² of area, and only as an accent **(est.)**.
- Each region gets one detail level. The focal area gets the most, the periphery about half as much, and shadows the least (dark areas lose detail).
- Leave implied areas. At least 25% of the subject should be low-detail planes **(est.)**.

## 3. Color budget with ramp discipline
| Canvas (longest side) | Total colors **(est.)** | Per material ramp **(est.)** |
|---|---|---|
| 128 | 24–40 | 4–6 |
| 192–256 | 32–64 | 5–7 |
| 320 and up (illustration) | 48–96 | 5–8 |
- Each ramp stays monotonic in value and hue-shifts 8–20° per step (core.md §5). More colors never excuses a straight ramp.
- Share darks and lights across materials. The darkest 1–2 colors should serve every ramp.
- Neighbouring steps must still be distinguishable at 1x. Merge any pair a viewer can't tell apart.
- Keep the palette indexed. List it with `get_palette` and never introduce a color outside it.

## 4. Internal anti-aliasing and dithering
- Use AA freely on interior edges (between materials and along form curves) with 1–3 intermediate tones. The strip length follows the step length.
- The outer silhouette may get AA only if the background is fixed and known (illustration). Never on game sprites over transparency.
- Use AA on line segments 2 px or longer. Never on 1:1 diagonals or straight runs.
- Dither only in large smooth gradients (sky, big metal panels, fog) or for rough materials. Use regular patterns (checker, 25/50/75%) with a 2–4 px transition band **(est.)**.
- No random-noise dither. No dither on faces or hands at any size.

## 5. Materials
- **Metal:** high contrast, from near-black to near-white. Sharp specular highlights, repeated as parallel bands of light and shadow along the form. Expect a strong rim or back light. Metal is rigid: no bending folds. Lights read colder and less saturated, darks warmer and more saturated.
- **Cloth:** soft, mostly 2–4-tone shading with little or no specular. Folds radiate from compression points (elbow, waist, grip). Folds under tension run parallel to the pull; slack fabric folds run perpendicular. Fold shadows fall on the cloth itself. Limit to 3–5 major folds per garment part **(est.)**.
- **Hair:** draw flow lines from the crown or cowlick. Block it as one mass, then group it into 3–7 locks **(est.)**. Shade per lock, add highlight bands across the locks (perpendicular to the flow), and give the tips clean tapering points. Don't draw single strands.
- **Skin:** use 4–6 tones with warm midtones and a cool or red-shifted shadow edge. Keep it soft. No hard specular except a tiny one on lips, nose tip or forehead for gloss **(est.)**. Never use gray shadows.
- **Wood:** medium base, grain as long nearly-parallel grooves, knots and rings sparse. Light the bark as one shape, not scale by scale. Raise contrast at plank joins, keep transitions slow, and keep highlights modest.
- **Stone:** large flat planes with crisp edges, a few cracks following the planes, chips only at corners. Avoid speckle noise. Porous rock means soft highlights; crystalline or metamorphic rock means stronger highlights.

## 6. Faces
- Proportions (adjust for style, but check the base): eyes at half the head height; hairline to brow to nose bottom to chin in equal thirds; eye gap equals one eye width; mouth width about equal to the pupil distance; ears from brow line to nose bottom.
- Draw in this order: colored-line sketch, flat base areas, then light blocks while you fix proportions, then details, highlights and AA last.
- Eyes are the focal point. Use the highest local contrast and 1 highlight pixel cluster per eye. Both eyes match in size and are placed on the same row (or a consistent tilt).
- Draw the nose and mouth with shading changes, not outlines, at 128 px and up.
- Flip horizontally to check symmetry and catch drift.

## 7. Hands
- Block the hand as a mitten (palm mass plus thumb) first, sized about 0.7–0.8 of face height **(est.)**.
- Split out fingers only where they're visible and needed: 4 fingers at 128 px and up, grouped into 2–3 masses when relaxed **(est.)**.
- Each finger is at least 2 px wide. Separate fingers with a shadow tone, not black lines.
- Check the gesture against a reference pose. Wrist direction and thumb placement matter more than finger count.

## 8. Layers
- One layer per part: `bg`, `body`, `cloth`, `hair`, `face`, `hands`, `props`, `fx`, and `sketch` (hidden at the end). Create that list with `scene_layers`, or one `add_layer` at a time.
- Sketch with a wireframe or color-coded dummy first, and lock proportions before rendering.
- Render back to front. Keep each part editable until the final cleanup.
- Use `set_layer_props` to hide layers during checks, so each part can be reviewed on its own.
- Merge or flatten only after the final critique passes, and save first.

## 9. Zoom-out schedule
- After every major pass (sketch, flats, light blocks, materials, details), take a 1x screenshot (`get_screenshot`, `scale: 1`) and a fit-to-view screenshot (omit `rect`). Pass `rect` to crop and zoom a region toward `maxSize`.
- During detail work, take a 1x screenshot about every 10 drawing calls **(est.)**.
- `get_pixels` reads at most 256x256 at a time, so dump large canvases in blocks. `get_ascii` and `validate_sprite` take the same `rect` chunks (`get_ascii` max 16384 cells; `validate_sprite` can take a 320x180 region in one call).
- Each check asks: Does the silhouette still read? Do 2–3 value masses dominate? Is the focal point still the strongest? Did detail add noise?
- Desaturate mentally or by temporary copy to check values. Flip horizontally once per major pass.

## 10. Don'ts (noise and "downscaled photo" signs)
- Many near-identical tones in a smooth gradient with no clear ramp steps. That is the resampled-photo look.
- Detail with even density everywhere. Every pixel textured; no rest areas.
- Single-pixel speckle texture on skin, stone or cloth.
- Outlines inside soft forms (cheeks, muscles) drawn in pure black.
- Pillow shading on large forms, or banding along edges.
- Semi-transparent pixels, filter blur, or auto-AA from scaling or rotation.
- Copying a photo's lighting accidents. Simplify and redesign for readability: enlarge the important features and drop unimportant ones.
- Mixed detail levels between parts that sit at the same depth.
