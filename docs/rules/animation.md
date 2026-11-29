# Animation Rules

All `core.md` rules apply to every frame. Animation exposes bad clusters, because a looping orphan pixel flickers.

## Principles
- **Key poses first.** Draw the extremes (contact, passing, peak, impact) and play them before adding in-betweens. If the motion doesn't read from keys alone, in-betweens won't save it.
- **Energy over smoothness.** Fewer, stronger frames beat many weak ones. Add an in-between only if playback shows a jump the eye can't bridge.
- **Timing lives in duration, not frame count.** Hold keys longer and move fast through transitions. When you cut frames, lengthen the rest so the cycle time stays about the same (8 x 80 ms is about 4 x 160 ms).
- **Squash and stretch: conserve area.** If width grows, height shrinks, and vice versa. Pixel count of the body stays within ±10% of the rest pose. Rigid objects (metal, stone) barely deform.
- **Anticipation.** Before a big action, move briefly the opposite way. Skip it, or limit it to ≤1 short frame, on player-controlled actions, since it reads as input lag.
- **Smears.** For a swing or dash faster than the eye can track, use 1 frame of stretched shape or motion arc in place of the limb or weapon. Never hold a smear more than 1 frame.
- **Overshoot and settle.** After the action, go past the rest pose by 1–2 px, then return.
- **Secondary motion.** Hair, cloth, tails and ears follow the main body 1–2 frames late and settle after it stops. Offset their loop so it doesn't peak on the same frame as the body.
- **Vertical bob.** Body and head rise and fall 1 px (2 px at 64 px) through walk, run and idle. Add slight horizontal give so the motion isn't purely up and down.
- **Arcs.** Hands, feet and weapon tips move along curves, not straight lines.
- **Sub-pixel motion.** For moves smaller than 1 px, shift the edge color (AA tone) instead of moving the whole shape.
- **Impact.** Hold the contact frame or freeze 1 frame (about 2–3x normal duration), and push the target. Use the freeze only for strong hits.

## Consistency across frames
- Keep the anchor fixed: feet stay on the same baseline row, and the sprite's center doesn't drift in place-loops.
- Volume stays constant: limb thickness, head size and palette are identical in every frame. Pixel count per body part stays within ±10% except in deliberate squash or stretch.
- Don't let clusters boil. A shape that doesn't move keeps exactly the same pixels; redraw only what moves.
- Light direction, outline style and color count match the static rules in every frame.
- Use `link_cels` for parts that don't change, such as a static background or prop layer.

## Recommended frame counts and timing (Aseprite ms per frame; default is 100)
| Cycle | Frames (min / good / rich) | ms per frame | Notes |
|---|---|---|---|
| Idle | 2 / 4 / 6 | 150–250 | Breathing bob of 1 px. With 3 frames or more, add secondary lag (hair, cloth). Can use a `pingpong` tag. |
| Walk | 4 / 6 / 8 | 100–150 | Keys: contact, down, passing, up for each leg. Arms swing opposite the legs. The planted foot moves backward. |
| Run | 4 / 6 / 8 | 70–100 | Lean the body forward. One frame with both feet off the ground. Larger bob than walk. Stride keys are extended limbs; passing has limbs tucked. |
| Attack (melee) | 3 / 5 / 7 | wind-up 80–120, strike 40–60, recovery 80–100 | Wind-up (skip for player) → smear/strike → hold impact → 2–4 recovery frames back to idle. Strike frames are the shortest. |
| Hit / hurt | 1 / 2 / 3 | 60–100 (first frame held longest) | Recoil away from the hit, 1–2 px knockback, optional 1-frame flash (palette swap to a light tone). Return to idle. |
| Jump | 3 / 5 / 7 | anticipation 60–80, air loops 100–150, land 60–80 | Segments: (crouch) → rise → apex/turn → fall (loopable) → land squash. Use separate tags so the game can hold rise and fall. |
| Death / KO | 3 / 5 / 8 | 80–150, last frame held | Ends on a non-looping final pose. |
- Set durations with `set_frame_duration` for each frame. Uneven durations are expected; don't set every frame to 100 ms.
- Name each cycle with `add_tag` (`idle`, `walk`, `run`, `attack`, `hit`, `jump_rise`, `jump_fall`, `land`). Use direction `forward` by default and `pingpong` only for symmetric motions.

## Loop seams
- The last frame must lead naturally into the first. Never repeat frame 1 at the end; that causes a stutter.
- Test the seam: play the loop at least 3 times and watch only the wrap point. No pop, jump or drift.
- Cycles sharing a starting pose (idle → walk → run) should begin from a compatible pose so the game can blend between them.
- Layered loops (body, cloth, effects) can use different lengths, but each must loop on its own. Avoid having every layer start its peak on frame 1.
- One-shot actions (attack, hit, land) end on a frame that matches idle frame 1, or on a pose 1 frame away from it.

## Animation check
1. Play the keys only, then the full cycle, both at target speed.
2. Use onion skin (or flip between frames with `get_screenshot` for each frame) to check the anchor, volume and arcs.
3. Use per-frame pixel dumps to find orphans and boiling pixels that change between frames without moving.
4. Confirm frame count and durations match the brief, and that the tags are named and the ranges are correct.
5. Export only after the checks pass (`export_spritesheet`).
