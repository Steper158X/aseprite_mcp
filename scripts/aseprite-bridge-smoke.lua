-- Smoke test for a real Aseprite. CI has no Aseprite binary; run it locally:
--   aseprite -b --script scripts/aseprite-bridge-smoke.lua
--
-- Checks the Lua behaviors that broke v0.2.0: json.decode userdata, tag
-- frame numbers, and a png export that does not rename the document.

local function fail(message)
  error(message)
end

local function isTableLike(v)
  local t = type(v)
  return t == "table" or t == "userdata"
end

local parsed = json.decode('{"token":"abc","luaKey":"k","port":7777}')
if not isTableLike(parsed) then
  fail("json.decode result was discarded (bridge.json token would stay empty)")
end
if parsed.token ~= "abc" or parsed.port ~= 7777 or parsed.luaKey ~= "k" then
  fail("json.decode userdata did not expose token, port, and luaKey")
end
if type(parsed) ~= "table" then
  print("json.decode returned " .. type(parsed) .. " (accepted via isTableLike)")
else
  print("json.decode returned a table")
end

local source = debug.getinfo(1, "S").source
local scriptPath = source:sub(1, 1) == "@" and source:sub(2) or source
local root = app.fs.filePath(app.fs.filePath(scriptPath))
local util = dofile(app.fs.joinPath(root, "aseprite-plugin", "lib", "util.lua"))
local handlers = dofile(app.fs.joinPath(root, "aseprite-plugin", "lib", "handlers.lua"))(util)

local sprite = Sprite(8, 8)
app.activeSprite = sprite
local tag = sprite:newTag(1, 1)
tag.name = "smoke"

local info = handlers.get_sprite_info({})
local found = nil
for _, item in ipairs(info.tags or {}) do
  if item.name == "smoke" then
    found = item
  end
end
if not found then
  fail("get_sprite_info omitted the smoke tag")
end
if found.fromFrame ~= 1 or found.toFrame ~= 1 then
  fail("tag frames were " .. tostring(found.fromFrame) .. "-" .. tostring(found.toFrame))
end

local filename = sprite.filename
local out = app.fs.joinPath(app.fs.userConfigPath, "aseprite-mcp-smoke.png")
local saved = handlers.save_sprite({ path = out, frame = 1 })
if sprite.filename ~= filename then
  fail("png export changed the document filename")
end
if not saved.saved or saved.frames ~= "single" or not app.fs.isFile(out) then
  fail("png export did not write a single frame")
end

-- A tagged animation is what makes GIF Options and the tags warning appear
-- in the GUI. Batch mode (-b) has no UI, so this checks the file, the
-- filename, and that show_alert is restored. Run the same script from
-- File > Scripts inside Aseprite to confirm no dialog opens.
sprite:newFrame()
local tagAll = sprite:newTag(1, #sprite.frames)
tagAll.name = "all"
local gifAlert = app.preferences.gif.show_alert
local gifLoop = app.preferences.gif.loop
local tagAlert = app.preferences.save_file.show_file_format_doesnt_support_alert
app.preferences.gif.show_alert = true
app.preferences.gif.loop = false
app.preferences.save_file.show_file_format_doesnt_support_alert = true

local gifOut = app.fs.joinPath(app.fs.userConfigPath, "aseprite-mcp-smoke.gif")
local gifSaved = handlers.save_sprite({ path = gifOut })
if sprite.filename ~= filename then
  fail("gif export changed the document filename")
end
if not gifSaved.saved or gifSaved.frames ~= "all" or gifSaved.loop ~= true or not app.fs.isFile(gifOut) then
  fail("gif export did not write every frame with loop on")
end
if app.preferences.gif.show_alert ~= true then
  fail("gif export left show_alert off")
end
if app.preferences.gif.loop ~= false then
  fail("gif export did not restore the loop preference")
end
if app.preferences.save_file.show_file_format_doesnt_support_alert ~= true then
  fail("gif export left the tags warning off")
end

local pngAll = app.fs.joinPath(app.fs.userConfigPath, "aseprite-mcp-smoke-frame.png")
local pngSaved = handlers.save_sprite({ path = pngAll })
if sprite.filename ~= filename or not pngSaved.saved or pngSaved.frames ~= "single" or not app.fs.isFile(pngAll) then
  fail("png export of a tagged sprite failed")
end

app.preferences.gif.show_alert = gifAlert
app.preferences.gif.loop = gifLoop
app.preferences.save_file.show_file_format_doesnt_support_alert = tagAlert

local preview = app.fs.joinPath(app.fs.userConfigPath, "aseprite-mcp-smoke-preview.png")
local rendered = handlers.render_preview({
  path = preview,
  maxSize = 64,
  grid = true,
})
if sprite.width ~= 8 or sprite.height ~= 8 then
  fail("preview resized the document")
end
if rendered.scale ~= 8 or rendered.width ~= 64 or rendered.height ~= 64 or not app.fs.isFile(preview) then
  fail("preview did not upscale 8x8 to 64 with nearest scale 8")
end
local full = handlers.render_preview({ path = preview, grid = true })
if sprite.width ~= 8 or full.scale ~= 128 or full.width ~= 1024 or full.height ~= 1024 then
  fail("default preview max is not 1024")
end
local zoomed = handlers.render_preview({
  path = preview,
  x = 2,
  y = 2,
  width = 4,
  height = 4,
  maxSize = 32,
})
if sprite.width ~= 8 or zoomed.cropWidth ~= 4 or zoomed.scale ~= 8 or zoomed.width ~= 32 then
  fail("preview crop did not zoom a 4x4 region to 32px")
end
local tiled = handlers.render_preview({ path = preview, tile = 3, scale = 1 })
if sprite.width ~= 8 or tiled.tile ~= 3 or tiled.width ~= 24 or tiled.height ~= 24 then
  fail("preview tile did not repeat the sprite 3x3")
end

print("aseprite-bridge-smoke ok")
