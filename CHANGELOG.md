# Changelog

## Unreleased

## 0.3.0

Fixed

- Every draw, layer, and palette call failed on a real Aseprite with `Field isGroup does not exist`, in headless mode after `new_sprite` and in live mode when a layer was named.
- The grouped `draw` and `palette` tools rejected arrays, so `pixels`, `rows`, `mask`, and `colors` could only be sent through the old names.
- `mask` was ignored by rect, line, ellipse, fill, and clear. `clear` ignored `scopeRect` when it also got `rect`. An empty mask now is an error instead of "edit everything".
- Reference and guide layers leaked into PNG, sheet, and tilesheet exports, `compare_reference` always failed, and drawing after `add_reference_layer` hit the locked layer.
- `link_cels` copied the cel instead of linking it.
- Indexed sprites exported with wrong colors.
- A sheet export or save that wrote nothing was reported as success. Unknown file extensions are refused.
- `export_tilesheet` could write outside the allowed folder.
- The selection was lost between headless calls. Two sessions shared one headless document. Tags accepted frames that do not exist. `duplicate_layer` lost opacity and blend mode.
- The server kept running, and kept the port, after its client closed.
- Relative paths failed when the app started the server in a system folder. They now start from `filesRoot`, which falls back to `~/aseprite-mcp`.
- `setup --aseprite` with a wrong path is an error.

Changed

- `tools/list` shows 39 tools instead of 81. The old per-action names still work. `ASEPRITE_MCP_LIST_OLD_NAMES=1` lists them again.
- The grouped tools reject arguments the action does not take. They used to ignore them.
- An empty `mask` and an unknown save or sheet file extension are errors.
- Guide layers from tile grids, templates, and pose guides stay out of exports.
- Relative paths start from the allowed folder, `filesRoot` in `get_status`.
- Each server process has its own headless document. A new session starts without the last one's sprite.
- The server sends instructions to the model when it connects, and errors say what to do next.
- The server updates an older installed Aseprite extension when it starts. Restart Aseprite to load it.
- `filmstrip`, `onion_preview`, and `compare_reference` return pictures large enough to read.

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
