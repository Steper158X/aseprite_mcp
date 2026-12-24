**English** | [ภาษาไทย](README.th.md)

# Aseprite MCP — Setup Guide

This project lets an AI assistant (Cursor, Claude Desktop, Antigravity, and similar apps) **draw pixel art live inside Aseprite** on your computer. You see every stroke on the canvas, you can undo with `Ctrl+Z`, and you can draw with the mouse at the same time.

You do **not** need to know programming to follow this guide. Work through the steps in order.

**Prefer the AI to install for you?** Copy the whole prompt below into Cursor (or another MCP-capable chat) and send it:

```text
Read this install playbook and install Aseprite MCP for me step by step.
I am a beginner — explain simply, do one step at a time, and run commands yourself when you can.

https://raw.githubusercontent.com/Steper158X/aseprite_mcp/main/docs/AI_INSTALL_PLAYBOOK.md
```

(Readable page: [docs/AI_INSTALL_PLAYBOOK.md](https://github.com/Steper158X/aseprite_mcp/blob/main/docs/AI_INSTALL_PLAYBOOK.md). If this repo is already open in the chat, you can `@docs/AI_INSTALL_PLAYBOOK.md` instead of the URL.)

---

## Examples of what this can make

| Animated Sprite (32×32, 4 Frames) | Animated Cozy Piano Room (96×96, 6 Layers, 4 Frames) |
| :---: | :---: |
| ![Animated Orange Cat created live via Aseprite MCP](docs/demo-orange-cat.gif) | ![Animated Cozy Isometric Piano Room created live via Aseprite MCP](docs/demo-piano-room.gif) |
| 4-frame smiling orange tabby | 4-frame isometric piano room with layers |

| 1. Room shell | 2. Window & decor | 3. Piano & bench | 4. Pianist | 5. Sunlight |
| :---: | :---: | :---: | :---: | :---: |
| ![Step 1](docs/layers/01-room-shell.png) | ![Step 2](docs/layers/02-window-decor.png) | ![Step 3](docs/layers/03-piano-bench.png) | ![Step 4](docs/layers/04-pianist.png) | ![Step 5](docs/layers/05-sunlight.png) |

---

## What you will set up

Three pieces work together:

1. **Aseprite** — the pixel art program (you already need a licensed copy).
2. **Aseprite MCP Bridge** — a small Aseprite extension that talks to the AI bridge.
3. **Aseprite MCP server** — a small local program your AI app starts automatically.

After setup, you open Aseprite, open your AI app, and type something like:  
`Create a 32x32 canvas and draw a cute orange cat`

---

## Before you begin — checklist

| Item | Notes |
| --- | --- |
| Aseprite installed | Steam or standalone is fine |
| An AI app that supports MCP | Cursor, Claude Desktop, or Antigravity |
| About 10–15 minutes | First-time setup only |
| **Node.js 20 or newer** | Required for the recommended npm install. Free download: https://nodejs.org/ (LTS) |

You can skip Node.js if you use a [GitHub Release zip](#alternative-install--release-zip) instead.

---

## Recommended install — npm

The package `@steper158x/aseprite_mcp` is published on npm. You do not clone this repository for the usual install. The published program is one file, so installing it does not add `@modelcontextprotocol/sdk`, `ws`, or `zod`.

### 1. Install Node.js (if you do not have it)

1. Go to https://nodejs.org/ and install the **LTS** version (20 or newer).
2. Close and reopen your terminal (PowerShell on Windows, Terminal on macOS).
3. Check that it works:

```bash
node --version
npx --version
```

You should see a Node version like `v20.x.x` or higher. If the command is not found, restart the computer once and try again.

### 2. Install the plugin and write MCP config

Open a terminal **in the project folder you have open in Cursor** (any folder is fine for Claude Desktop or Antigravity). Run one command:

```bash
# Cursor (writes .cursor/mcp.json in the current project; removes aseprite from ~/.cursor/mcp.json so only one server runs)
npx -y @steper158x/aseprite_mcp setup --cursor

# Claude Desktop
npx -y @steper158x/aseprite_mcp setup --claude

# Antigravity
npx -y @steper158x/aseprite_mcp setup --antigravity

# pi (writes ~/.pi/agent/mcp.json, same mcpServers shape)
npx -y @steper158x/aseprite_mcp setup --pi

# Any other MCP client: print the JSON and paste it yourself
npx -y @steper158x/aseprite_mcp setup --print
```

Run **one** server on port 7777. A second client (Cursor and pi, or `pi mcp list`) takes the port and the plugin stays disconnected.

Setup installs the Aseprite extension and tries to find Aseprite for you. If the summary says Aseprite was not found, find the program below and run the same command again with:

```bash
npx -y @steper158x/aseprite_mcp setup --cursor --aseprite "C:/path/to/Aseprite.exe"
```

Use `--claude`, `--antigravity`, or `--pi` instead of `--cursor` when that is your app. Other clients use `--print`.

Then **fully quit and reopen Aseprite**.

The first time the extension runs, Aseprite may ask whether to trust its scripts. Tick **Give full trust to this script** and allow it, once for each file it asks about. Until you answer that window, drawing requests wait and then time out.

Check: in Aseprite go to **Edit → Preferences → Extensions**. You should see **Aseprite MCP Bridge** and it should be checked.

You can also open **File → MCP Bridge...** later to see Connect / Disconnect status.

### 3. Find your Aseprite path (if setup did not)

Your AI config needs the full path to the Aseprite program (for drawing even when the window is closed).

#### Windows (Steam)

1. Open Steam.
2. Right-click **Aseprite** → **Manage → Browse local files**.
3. Copy the folder path, then add `\Aseprite.exe` at the end.

Common examples:

- `C:\Program Files (x86)\Steam\steamapps\common\Aseprite\Aseprite.exe`
- `D:\SteamLibrary\steamapps\common\Aseprite\Aseprite.exe`

#### macOS

Typical path:

- `/Applications/Aseprite.app/Contents/MacOS/aseprite`

If you installed from Steam, it may live under:

- `~/Library/Application Support/Steam/steamapps/common/Aseprite/Aseprite.app/Contents/MacOS/aseprite`

### 4. What the MCP config looks like

Setup writes an entry named `"aseprite"`, including a generated bridge token. This is the shape (your `ASEPRITE_PATH` and token will differ). Copy `.cursor/mcp.json.example` if you are writing the file by hand, then run setup so the token is filled in. The real `.cursor/mcp.json` is gitignored.

```json
{
  "mcpServers": {
    "aseprite": {
      "command": "npx",
      "args": ["-y", "@steper158x/aseprite_mcp"],
      "env": {
        "ASEPRITE_PATH": "<ASEPRITE>",
        "ASEPRITE_MCP_TOKEN": "<written by setup>",
        "ASEPRITE_MCP_PORT": "7777"
      }
    }
  }
}
```

If you edit the file yourself, merge that object inside `"mcpServers"` and keep any other servers you already have.

On Windows, either style works in JSON:

- Forward slashes: `C:/Users/Alex/...`
- Or escaped backslashes: `C:\\Users\\Alex\\...`

**Cursor**

- In a project: `.cursor/mcp.json`
- Otherwise: `~/.cursor/mcp.json`

Then open **Cursor Settings → MCP** and refresh / reload.

**Claude Desktop**

- **Windows:** press `Win+R`, paste `%APPDATA%\Claude`, press Enter, open `claude_desktop_config.json`
- **macOS:** `~/Library/Application Support/Claude/claude_desktop_config.json`

Fully quit Claude Desktop (including the tray icon) and open it again.

**Antigravity**

Edit `~/.gemini/config/mcp_config.json`  
(Windows: `C:\Users\<YourUsername>\.gemini\config\mcp_config.json`)

Refresh MCP servers from the Antigravity UI (or start a new chat).

---

## First test

1. Open **Aseprite** and leave it open.
2. Open your AI app.
3. Ask:

```text
Check Aseprite MCP status
```

You want a reply that says the bridge is connected (Live), or at least that the server is running.

Then try:

```text
Create a 32x32 RGB sprite and draw a cute smiling orange cat on its own layer
```

Watch the Aseprite window. Pixels should appear live.

### Live web preview (optional)

While the AI app has the MCP server running, open the preview URL from `get_status` (it includes a local token). The server also prints that URL on startup. A page opened without the token is rejected.

- `http://127.0.0.1:7777/?token=…` — interactive preview
- the same URL with path `/preview.png` — latest image only

Status badge meanings:

- **LIVE** — connected to open Aseprite
- **HEADLESS** — drawing in the background without the GUI
- **DISCONNECTED** — waiting for Aseprite or the first render

---

## Everyday use

### Draw together (Live mode)

1. Keep Aseprite open.
2. Chat with the AI as usual.
3. Each AI drawing command is one Undo step → press **`Ctrl+Z`** once to undo that step. Tools that build a whole scene (particles, pose guides, templates, timing presets) take several.
4. You can paint with Aseprite tools at any time while the AI works.
5. For animations, press **`Enter`** in Aseprite to preview playback.

### Draw with Aseprite closed (Headless mode)

If `ASEPRITE_PATH` is set correctly, the server can still draw using Aseprite in the background. Use the web preview to watch progress, then ask the AI to save or export the file.

### Example prompts

- `Check Aseprite MCP status`
- `Create a 32x32 RGB sprite and draw a cute smiling orange tabby cat on its own layer`
- `Take a screenshot of the canvas and check if the proportions look good`
- `Turn this into a 4-frame tail-wagging animation at 160ms per frame`
- `Add a Shadow layer with 50% opacity and multiply blend mode`
- `Save this sprite as art/cat.aseprite and also export art/cat.gif`
- `Add a walk tag on frames 1-4 and export a horizontal spritesheet to art/walk.png`

Open, save, and export paths stay inside one folder, shown as `filesRoot` in `get_status`. It is the folder the server was started from. Some apps start servers in a system folder such as `C:\Windows\System32`, and then it is `aseprite-mcp` in your home folder. Relative paths start there. To use another folder, set `ASEPRITE_MCP_FS_ROOT` to that folder, or to `*` to turn the sandbox off.

If Aseprite was connected and then closes or reloads, auto mode waits briefly and then reports that it is disconnected. It does not keep drawing into a hidden background file. Set `ASEPRITE_MODE=headless` when you want that background file on purpose. Each AI session gets its own background file, so save anything you want to keep. If the port is already taken, auto mode uses headless and says so in `get_status`.

The bridge can also edit animation tags, resize or crop the canvas, flip and rotate, reorder and duplicate layers, move cels, and change the selection. Tilemaps, slices, the pixel grid, and text layers are not supported.

## Pixel art

`get_screenshot` uses nearest-neighbor scaling and aims for 1024px on the long side, so a small sprite is scaled up without blurring. Pass `rect` to crop a region first and zoom it to that size. Omit `rect` to fit the whole sprite. `grid: true` draws a one-pixel lattice on that preview image. The sprite file is left as it is.

`get_ascii` prints a layer or rectangle as a glyph grid. `draw_ascii` paints that same text back, and `.` becomes a transparent pixel, so a bad pixel is one character to change.

```text
origin 0 0
. - transparent
0 0 #1d2b53ff
---
.0
00
```

`get_ascii` and `validate_sprite` take a `rect`, so a 320×180 scene is read in chunks. `validate_sprite` with `tileable` checks that opposite edges match. `scene: true` raises the color budget to at least 32 and treats orphans and banding as notes.

`apply_palette_preset` loads `pico-8`, `game-boy`, `cga`, `dusk-5`, `moss-5`, or `ink-4`. `palette_lock` can `reject` or `snap` a draw color that is not in the sprite palette. `palette_ramp` builds a hue-shifted ramp. `palette_analyze` counts colors and reports ramps, near-duplicates, and weak contrast. `validate_sprite` returns lint issues with coordinates. `recolor_shade` steps a region along the palette ramp. `snap_to_palette` maps each pixel to the nearest palette color.

`scene_layers` creates `bg-far`, `bg-mid`, `fg`, and `fx` in one call. `generate_particles` paints a seeded loop of rain, snow, leaves, fire, smoke, sparks, fireflies, or dust (or a custom glyph) onto new layers. Near particles are larger and faster. The last frame lands on the first, and pixels stay opaque unless asked. `preview_tiled` repeats a cel or region 3×3 in the screenshot so tile seams show up. The sprite file is left as it is.

`draw`, `layer`, `frame`, `sprite`, `cel`, and `palette` group related calls behind an `action` argument. The `action` description lists the arguments of each action, and an argument the action does not take is an error. The old names (`draw_pixels`, `add_layer`, `add_frame`, and the rest of those families) still work with the same arguments, but `tools/list` no longer shows them. Set `ASEPRITE_MCP_LIST_OLD_NAMES=1` if your client only calls tools it can see. The list is 39 tools and about 45 KB of JSON.

`bun run scripts/evals/run.ts` drives four fixed briefs in headless mode and writes `artifacts/evals/summary.md`. It needs Aseprite, so CI does not run it.

`new_sprite_from_template` starts a 16, 32, or 64 character, a 320x180 scene, or a 16 or 32 tile, with a palette, layers, and a brief. `create_tile_grid`, `check_tile_seams`, and `export_tilesheet` build and check a tile grid. `draw_text_bitmap` draws printable ASCII in a 3x5 or 5x7 font.

`filmstrip` places frames side by side. `onion_preview` tints the previous frame cool and the next frame warm under the current frame. `pose_templates` draws idle, walk, run, or attack stick guides at 16, 32, or 64. `apply_timing_preset` sets the frame durations from the animation rules.

`outline` draws an outer, inner, or shadow-side edge. `dither` fills a region with a 2x2 or 4x4 pattern between two colors. Drawing tools take `selection`, `scopeRect`, or `mask` to limit the change.

`set_brief` stores the size, palette, view, light direction, outline style, and subject on the sprite. `get_brief` reads it back. `add_reference_layer` imports a picture as a locked, faint layer that stays out of exports. `compare_reference` shows the art and that reference side by side.

`critique_sprite` returns a 1x screenshot, a fit screenshot, the validate issues, and the rubric that matches the canvas (sprite, scene, hi-detail, or effects). The `pixel-art-critique` prompt asks a separate reviewer to score each category from 1 to 10 with coordinates. Ship when the overall is at least 7 and no category is under 5. Stop after 3 fix rounds.

The pixel-art rules live in `docs/rules/`. The server exposes `rules://core`, `rules://workflow`, `rules://animation`, `rules://critique`, `rules://landscape`, `rules://hi-detail`, and `rules://effects`, plus the prompts `pixel-art-core`, `pixel-art-workflow`, `pixel-art-animation`, `pixel-art-critique`, `pixel-art-landscape`, `pixel-art-hi-detail`, and `pixel-art-effects`. `docs/rules/sources.md` is a maintainer reading list and is not served.

---

## Alternative install — release zip

Each GitHub Release (tags `v*`) includes one zip per system. Node.js is not required.

| System | Zip | Program inside |
| --- | --- | --- |
| Windows x64 | `aseprite-mcp-windows-x64.zip` | `aseprite-mcp-windows-x64.exe` |
| Windows arm64 | `aseprite-mcp-windows-arm64.zip` | `aseprite-mcp-windows-arm64.exe` |
| macOS Apple silicon | `aseprite-mcp-darwin-arm64.zip` | `aseprite-mcp-darwin-arm64` |
| macOS Intel | `aseprite-mcp-darwin-x64.zip` | `aseprite-mcp-darwin-x64` |
| Linux x64 | `aseprite-mcp-linux-x64.zip` | `aseprite-mcp-linux-x64` |
| Linux arm64 | `aseprite-mcp-linux-arm64.zip` | `aseprite-mcp-linux-arm64` |

1. Download the zip for your system from the latest GitHub Release.
2. Extract it somewhere permanent, for example `C:\Tools\aseprite-mcp\`.
3. Keep `aseprite-plugin` and `preview` next to the executable. Do not delete them.
4. Run setup once. On Windows:

```bash
aseprite-mcp-windows-x64.exe setup --cursor
```

On macOS or Linux, run the matching program name from the table with the same arguments (`setup --cursor`, `--claude`, `--antigravity`, `--pi`, or `--print`).

5. In MCP config, point `"command"` at that executable and leave `"args"` as `[]`.

```json
{
  "mcpServers": {
    "aseprite": {
      "command": "C:/Tools/aseprite-mcp/aseprite-mcp-windows-x64.exe",
      "args": [],
      "env": {
        "ASEPRITE_PATH": "<ASEPRITE>",
        "ASEPRITE_MCP_TOKEN": "<written by setup>",
        "ASEPRITE_MCP_PORT": "7777"
      }
    }
  }
}
```

---

## Alternative install — build from source

Use this when you cloned the repository and want to run **this** checkout instead of the published npm package.

Requirements:

- Node.js 20 or newer (npm comes with it)
- This repository on disk

Bun is not required to build or run the server. `npm run build` and `bun run build` both run the same Node script (`scripts/build.mjs`).

```bash
git clone https://github.com/Steper158X/aseprite_mcp.git
cd aseprite_mcp
npm install
npm run build
node dist/bin.js setup --cursor
```

`npm install` downloads libraries once. `npm run build` creates:

- `dist/bin.js` — the program your AI app will run
- `dist/aseprite-mcp-bridge.aseprite-extension` — the Aseprite plugin package
- `dist/preview/` — files for the live web preview page

You can drag that `.aseprite-extension` file onto the Aseprite window instead of using `install-plugin`. If Aseprite asks for script / network permission, choose **Give full trust** (or the closest wording), then restart Aseprite.

Manual MCP entry for a local build. Replace `<PROJECT>` and `<ASEPRITE>` with your paths:

```json
{
  "mcpServers": {
    "aseprite": {
      "command": "node",
      "args": ["<PROJECT>/dist/bin.js"],
      "env": {
        "ASEPRITE_PATH": "<ASEPRITE>",
        "ASEPRITE_MCP_TOKEN": "<written by setup>",
        "ASEPRITE_MCP_PORT": "7777"
      }
    }
  }
}
```

Prefer `node dist/bin.js setup --cursor` so the token is generated for you. Setup writes it into the MCP `env` and into the Aseprite extension. Restart Aseprite after setup or after a port change so the extension picks up the new file.

If the AI app cannot find `node`, set `"command"` to the full path of `node.exe` (Windows: `where.exe node`) or `node` (macOS/Linux: `which node`).

People who change the code also need [Bun](https://bun.sh/) for unit tests (`npm test` / `bun test`) and for release executables (`bun run build:binaries`).

---

## Troubleshooting

| Problem | What to try |
| --- | --- |
| `node` or `npx` is not recognized | Reinstall Node.js LTS, then open a **new** terminal. On Windows, reboot once if needed. |
| AI says it cannot find `node` or `npx` | In MCP config, set `"command"` to the full path of `node.exe` or `npx.cmd` (Windows: `where.exe node` and `where.exe npx`). |
| Extension missing / Disconnected | **Edit → Preferences → Extensions** → enable **Aseprite MCP Bridge** → restart Aseprite → **File → MCP Bridge... → Connect** while the AI app is open. |
| "Aseprite request … timed out" | Look at the Aseprite window. A trust question or another dialog is usually open. Tick **Give full trust to this script** and allow it. |
| "Aseprite is running extension …" | The server updates an older installed extension when it starts. Restart Aseprite to load the new one. |
| Port 7777 already in use | Usually two `aseprite` entries (project `.cursor/mcp.json` **and** `~/.cursor/mcp.json`) or an orphan Node process. Run `npx -y @steper158x/aseprite_mcp setup --cursor` again (it clears the duplicate), kill orphans, refresh MCP once. Last resort: `"ASEPRITE_MCP_PORT": "7778"` in MCP `env`, run setup again (or restart the server so it rewrites the bridge file), then restart Aseprite. The extension reads the port from that file on connect. |
| Headless does nothing | Double-check `ASEPRITE_PATH` points to the real `Aseprite.exe` / `aseprite` binary, not a folder. |
| Setup wrote the wrong folder | For Cursor, run setup from inside the project folder you have open. Use `--print` first to preview. |
| `npm run build` fails | Run it from the repository root with Node.js 20+. `npm install` must finish first so the `esbuild` dev dependency is present. |
| Preview page is blank or says Unauthorized | Start a chat that loads the MCP server, then open the `previewUrl` from `get_status` (it contains the token). The server log prints the page address without the token and names the file that holds it. |

### Disconnected

The bridge dialog says Disconnected when the plugin cannot finish the WebSocket handshake.

1. **One listener on 7777.** `get_status` names the process when it can (`ss -ltnp` or `lsof -nP -iTCP:7777 -sTCP:LISTEN` on macOS/Linux; `netstat -ano -p tcp` on Windows). Stop the extra MCP server. Closing Aseprite does not free the port.
2. **Token.** The plugin reads `bridge.json` (and the extension's `bridge.local.json`) on every reconnect. If you changed the token or port, restart Aseprite once so it loads the new file. The server log points at the config file and does not print the token.
3. **Origin.** Aseprite sends `Origin: ws://127.0.0.1:7777`. That loopback origin is accepted. A browser page from another site is not.
4. **Restart Aseprite** after install, after a token or port change, and after the server has been down long enough that the dialog stayed disconnected.

---

## Extra settings (optional)

Add these under the `"env"` block in your MCP config only if you need them:

| Name | Default | Meaning |
| --- | --- | --- |
| `ASEPRITE_PATH` | (empty) | Path to Aseprite for headless drawing |
| `ASEPRITE_MODE` | `auto` | `auto`, `live`, or `headless`. After the GUI has connected once, `auto` waits for it to return instead of switching to the headless file. If this process cannot bind the port, `auto` uses headless and says so |
| `ASEPRITE_MCP_PORT` | `7777` | Preview and bridge port. Setup stores it so the extension uses the same port |
| `ASEPRITE_MCP_TOKEN` | generated | Required shared secret. `setup` creates it. The server also creates one on startup if it is missing |
| `ASEPRITE_MCP_FS_ROOT` | server working directory, or `~/aseprite-mcp` when that is a system folder | Open/save/export must stay inside this folder, and relative paths start from it. `*` or `unrestricted` disables the check |
| `ASEPRITE_MCP_LIST_OLD_NAMES` | unset | Set `1` to show the old per-action tool names in `tools/list` |
| `ASEPRITE_MCP_OPEN_PREVIEW` | `0` | Set `1` to open the preview page when the server starts |
| `ASEPRITE_MCP_ALLOW_LUA` | unset | Set `1` to register `run_lua`, and also enable Allow run_lua in **File → MCP Bridge...** |
| `ASEPRITE_MCP_CALL_TIMEOUT_MS` | `15000` | How long a live request may run |
| `ASEPRITE_MCP_HEADLESS_TIMEOUT_MS` | `30000` | How long one headless Aseprite process may run |
| `ASEPRITE_MCP_RECONNECT_MS` | `4000` | How long auto mode waits for Aseprite to reconnect |
| `ASEPRITE_MCP_CONFIG_DIR` | per-user config dir | Override where `bridge.json` (token, lua key, port) is stored |

---

## For developers

```text
AI Client ──(stdio MCP)──► Node server
                             ├─ Live  → WebSocket → Aseprite extension
                             ├─ Headless → Aseprite -b --script
                             └─ Web Preview on :7777
```

Useful commands from the project folder:

| Command | Purpose |
| --- | --- |
| `npm install` | Install dependencies (Node.js 20+) |
| `npm run build` | Build `dist/bin.js` + extension with Node |
| `bun run build` | Same build script as `npm run build` |
| `npm run typecheck` | Typecheck with `tsc --noEmit` |
| `npm run start:node` | Run the MCP server with Node |
| `npm test` | Unit tests (requires Bun on `PATH`). Set `ASEPRITE_PATH` to also run `tests/aseprite.test.ts` against a real Aseprite. CI has no Aseprite and skips that file, so run it before a release |
| `bun run build:binaries` | Compile release executables (requires Bun) |
| `node dist/bin.js setup --help` | Setup wizard options |
| `node dist/bin.js install-plugin` | Install extension into Aseprite |
| `node dist/bin.js package-plugin` | Build `.aseprite-extension` only |

End users install with `npx` or a release zip. Building from this repository needs Node.js 20 or newer. Bun is only required for unit tests and `build:binaries`.
