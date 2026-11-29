# Animated Effects and Particles

For weather, ambient particles and VFX. `core.md` and `animation.md` still apply.
Numbers marked **(est.)** are our own estimates; all others trace to `sources.md`.
`generate_particles` paints the loop on new layers from a preset (rain, snow, leaves, fire, smoke, sparks, fireflies, dust) or a custom glyph. Pass count, depth, angle, speed, wind, gravity, spawn, frames, duration, and seed. It wraps the canvas so the last frame meets the first, and pixels stay opaque unless `allowSemiTransparent` is set. Read a region with `get_ascii` or `validate_sprite`. `get_pixels` is still max 256x256. Tile the result with `preview_tiled`.

## 1. General
- Put effects on their own layers. `generate_particles` creates `fx-far`, `fx-mid`, and `fx-near` (pass `layer` to change the prefix). Add `fx-front` for anything in front of the subject. Never paint effects into the art layers.
- Animate one particle (or one wave) through its whole life, then the next. Don't try to draw the whole system at once.
- Particles are opaque palette colors. Use semi-transparency only when the target engine blends it and the brief allows it. Fade by stepping down palette tones, or by shrinking (3x3 → 2x2 → 1x1 → gone), not with alpha.
- Every effect follows the scene's light and palette. Effects that emit light (fire, sparks, fireflies) are the brightest values in their area.
- Effects support the subject. They never hide its silhouette and never take on the highest contrast unless they are the focal point.

## 2. Size relative to scene (est.)
| Particle | 160–320 px scene: far / near | 480–640 px scene: far / near |
|---|---|---|
| Rain streak (length) | 2–3 / 4–6 px | 3–5 / 6–10 px |
| Snowflake | 1x1 / 2x2 px | 1x1 / 3x3 px |
| Leaf | 2x2 / 3x3 px | 2x2 / 4x4 px |
| Dust / spark | 1x1 / 2x1 px | 1x1 / 2x2 px |
| Firefly / sparkle | 1 px core / 1 px plus a 4-px cross | 1 px / 2x2 core plus a cross |
| Bubble | 2x2 / 4x4 ring | 3x3 / 6x6 ring |
- A particle never exceeds about 1/4 of the sprite it interacts with **(est.)**.

## 3. Depth layers
- Use 2–3 depth layers. From far to near, the particle gets **bigger, faster, brighter/higher contrast and fewer**. Far particles are smaller, slower, paler (toward the sky color) and more numerous. `generate_particles` does this when `depthLayers` is 2 or 3.
- Avoid simple speed ratios between layers (1:2, 1:4). Use ratios like 2:3 or 3:5 so the layers don't sync and reveal the loop **(est.)**. The generator snaps each speed to a whole number of canvas crossings so the loop closes. Call it once per layer, with that layer's `speed`, when the layers need different ratios.
- Offset each layer's start frame and position by an uneven amount.

## 4. Speed, angle, wind
- Move at whole pixels per frame, a constant amount per layer. Pick the speed so that it divides the loop length (§6).
- Wind sets one angle for the whole layer, using a clean slope: vertical, 1:3, 1:2 or 1:1. Rain streaks are drawn along their direction of travel.
- Wind direction is shared by every effect and every moving element: rain, leaves, smoke, cloth, grass sway.
- Light, drifting particles (snow, leaves, dust, fireflies, embers) follow a gentle S-curve. The horizontal wobble is ±1–2 px over 8–16 px of travel **(est.)**.
- Falling leaves flip: cut the top or side half of the 2x2 particle every other frame. Rotate around one pivot pixel.

## 5. Frame counts and timing
| Effect | Frames | ms per frame | Notes |
|---|---|---|---|
| Rain | 4–8 | 40–70 **(est.)** | fast, straight streaks; add 3–4-frame splashes at impact |
| Snow | 8–16 | 80–150 **(est.)** | slow drift; far layer moves 1 px/frame |
| Falling leaves | 8–16 per leaf path | 100–200 | moves 1 px/frame (2x2 particle); flip every other frame |
| Leaf/foliage rustle | 4 | ~200 | each leaf has 2–4 positions; a wave passes leaf to leaf |
| Flag/cloth wave | 6 | 80–120 **(est.)** | flow points 12 px apart moving 2 px/frame (= 6-frame loop) |
| Fire (loop) | 4–8 | 60–100 **(est.)** | start a new flame wave every 2–3 frames |
| Smoke puff | 5–8 | 80–120 **(est.)** | grows, drifts, thins out, then breaks up |
| Explosion | 4 minimum, 6–10 typical | 40–80 **(est.)** | flash → blast → fire (fades fast) → smoke (fades slow) |
| Sparks / hit spark | 2–4 | 30–60 **(est.)** | linear burst, then gone |
| Dust kick / landing | 3–5 | 60–100 **(est.)** | spreads outward from ground contact |
| Water splash | 3–5 | 50–80 **(est.)** | crown up, drops arc, drops fall |
| Fireflies / sparkles | 6–12 per blink | 80–150 **(est.)** | blink off and on; don't sync |
| Bubbles | 6–12 per rise | 80–120 **(est.)** | random horizontal wobble; pop or fade at the top |
- Set the timing per frame with `set_frame_duration` (or `durationMs` on `generate_particles`). One-shot effects (explosion, splash, spark) get a tag and don't loop.

## 6. Seamless loops
- Edge wrap: anything that leaves one edge re-enters from the opposite edge on the next step, at the same speed and angle. `generate_particles` does this wrap.
- Loop arithmetic: loop frames × speed (px/frame) = a whole multiple of the wrap distance (tile width or height). Choose a wrap size with many divisors (16, 32, 48, 64, 96).
- After the last frame, every particle is exactly where frame 1 expects it. Never duplicate frame 1 at the end.
- Combine loops of different lengths only if each divides the total loop length, or accept that the combination is not a perfect loop and avoid a visible seam.
- Don't start every particle or cycle on frame 1. Stagger birth frames across the loop.
- Test by playing the loop at least 3 times, and with `preview_tiled` to check the edges.

## 7. Controlled randomness
- Vary size, start frame, path offset and color, each within 2–3 fixed options **(est.)**. Never make every particle unique.
- Spacing rule: in any frame, no 3 or more particles of one layer line up in a straight row, column or diagonal, and spacing is never uniform **(est.)**.
- Density stays even across the canvas: no clumps and no empty bands larger than about 1/4 of the canvas **(est.)**.
- Hand-place or edit generated positions. Check `get_ascii` (pass `rect` on a large canvas) for accidental lines or lanes.

## 8. Effect recipes
- **Rain:** 1-px-wide streaks in a light, desaturated sky tone, just 1–2 value steps off the background **(est.)**. Add ground splashes and puddle ripples. Darken and cool the scene palette.
- **Snow:** round 1x1 or 2x2 flakes, no shading below 3x3. Near flakes are the lightest tone; far flakes drift toward the sky tone.
- **Leaves:** 2–3 colors per leaf. Flutter path with flips. Color matches the trees in the scene.
- **Fire:** draw the flame waves upward. Start each wave bright and wide at the base and taper it to a point as it rises and fades. The motion is fastest in the middle. The base keeps its volume; particles detach from the tip. Embers flicker and move slightly. Brightest tones at the bottom and core, darkest at the edges and tips.
- **Smoke:** round puffs that grow, slow down, lighten toward the background and break apart into 2–3 smaller puffs. Avoid breaking them into noise.
- **Sparks:** short bright streaks along straight or arcing paths. A 1-frame contrast flash at the origin helps sell the impact.
- **Dust:** low ground-level puffs that move outward and up, then settle. Low contrast, colored like the ground.
- **Water splash:** a crown of droplets, then 2–4 drops on arcs, then small ripples. Use water palette tones only.
- **Fireflies:** 1-px warm core and optional 1-tone cross glow. Wandering paths. Blink offsets are unsynchronized.
- **Bubbles:** hollow rings with a 1-px highlight. They rise with random horizontal sway, and things underwater wobble in a sine wave.
- **Sparkles/shine:** a 4-point cross that grows then shrinks over 3–5 frames, or a diagonal shine sweep across a surface.
- **Explosion layers:** flash, blast, fire and smoke as separate layers. Use sharp angles in the blast and avoid noise. Add debris after the fire.

## 9. Don'ts
- Semi-transparent particles or blur used to mean "soft". Use palette steps instead.
- Particles that move fractional or uneven distances, jittering speed within one layer.
- Grid-like or synchronized particles; every cycle starting on frame 1.
- Effects whose loop seam pops (missing or doubled particles at the wrap or the loop end).
- Pure white rain, or effects brighter than the light sources that motivate them.
- Wind blowing different ways for different elements.
- Noise clouds (1-px speckle) in place of shaped smoke or dust.
- Effects drawn on art layers, or covering the subject's face or silhouette.
