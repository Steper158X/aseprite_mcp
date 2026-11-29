# Changelog

## Unreleased

## 0.2.2

- The npm package bundles its runtime into `dist/bin.js` and publishes with no dependencies.
- Pixel-art tools: ASCII view and round-trip, palette presets and lock, ramps, analyze, validate (including tileable and scene), recolor and snap, region screenshots, tiled preview, scene layers, and particle loops.
- Rule resources: `rules://core`, `rules://workflow`, `rules://animation`, `rules://critique`, `rules://landscape`, `rules://hi-detail`, and `rules://effects`.
- GIF, JPEG, WebP, TGA, CSS, and SVG saves silence Aseprite's format-options dialogs.
- `critique_sprite` returns screenshots, validate issues, and the matching rubric. The `pixel-art-critique` prompt scores each category from 1 to 10.
- `set_brief` and `get_brief` store a pixel brief on the sprite. `add_reference_layer` imports a locked reference that stays out of exports. `compare_reference` shows the art and the reference side by side.
- `outline` and `dither` paint edges and Bayer patterns. Draw tools accept `selection`, `scopeRect`, or `mask`.
- `filmstrip`, `onion_preview`, `pose_templates`, and `apply_timing_preset` cover animation review, onion tint, stick-figure guides, and frame timing.
- `new_sprite_from_template` starts a 16, 32, or 64 character, a 320×180 scene, or a 16 or 32 tile.
- `create_tile_grid`, `check_tile_seams`, and `export_tilesheet` build and check a tile grid. `draw_text_bitmap` draws ASCII in a 3×5 or 5×7 font.
- `draw`, `layer`, `frame`, `sprite`, `cel`, and `palette` group related calls behind an `action` argument. The old names remain as deprecated aliases. `tools/list` is 81 tools and 54806 bytes, down from 75 tools and 65538 bytes before grouping.
- `scripts/evals/` runs four fixed briefs headless and writes a markdown summary. CI does not run it.

## 0.2.1

- Handshake and live-bridge fixes for a real Aseprite.

## 0.2.0

- First published release of the local Aseprite MCP bridge.
