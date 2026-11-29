-- Smoke test for a real Aseprite. CI has no Aseprite binary; run it locally:
--   aseprite -b --script scripts/aseprite-bridge-smoke.lua
--
-- Checks the two Lua behaviors that broke v0.2.0 against Aseprite's json
-- library: json.decode returns userdata, and tag frame ranges are numbers.

local function isTableLike(v)
  local t = type(v)
  return t == "table" or t == "userdata"
end

local function fail(message)
  error(message)
end

local parsed = json.decode('{"token":"abc","luaKey":"k","port":7777}')
if not isTableLike(parsed) then
  fail("json.decode result was discarded (bridge.json token would stay empty)")
end
if parsed.token ~= "abc" or parsed.port ~= 7777 or parsed.luaKey ~= "k" then
  fail("json.decode userdata did not expose token, port, and luaKey")
end
-- The v0.2.0 check was `type(parsed) ~= "table"`, which drops userdata.
if type(parsed) ~= "table" then
  print("json.decode returned " .. type(parsed) .. " (accepted via isTableLike)")
else
  print("json.decode returned a table")
end

local sprite = Sprite(8, 8)
app.activeSprite = sprite
local tag = sprite:newTag(1, 1)
tag.name = "smoke"
local fromFrame = tag.fromFrame
local toFrame = tag.toFrame
local fromNumber = type(fromFrame) == "number" and fromFrame or fromFrame.frameNumber
local toNumber = type(toFrame) == "number" and toFrame or toFrame.frameNumber
if type(fromNumber) ~= "number" or type(toNumber) ~= "number" then
  fail("tag fromFrame/toFrame did not resolve to frame numbers")
end
if fromNumber ~= 1 or toNumber ~= 1 then
  fail("expected tag range 1-1, got " .. tostring(fromNumber) .. "-" .. tostring(toNumber))
end

print("aseprite-bridge-smoke ok")
