import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type LuaEngine, LuaFactory } from "wasmoon";

/**
 * Runs the plugin's own Lua against a double that is as strict as Aseprite where it matters:
 * reading an unknown field raises, and json.decode returns userdata instead of tables.
 */
const STRICT_ASEPRITE = `
local objects = setmetatable({}, { __mode = "k" })
local plainType = type
function type(v) return objects[v] and "userdata" or plainType(v) end
function strict(kind, fields)
  local object = setmetatable({}, {
    __index = function(_, key)
      if fields[key] == nil then error("Field " .. tostring(key) .. " does not exist on " .. kind) end
      return fields[key]
    end,
  })
  objects[object] = true
  return object
end
local function decoded(value)
  if plainType(value) ~= "table" then return value end
  local copy = {}
  for k, v in pairs(value) do copy[k] = decoded(v) end
  local object = setmetatable({}, { __index = copy, __len = function() return #copy end })
  objects[object] = true
  return object
end
stored = {}
json = {
  encode = function(value) stored[#stored + 1] = value return "json:" .. #stored end,
  decode = function(text) return decoded(stored[tonumber(text:match("^json:(%d+)$"))]) end,
}
function request(value) return decoded(value) end
ColorMode = { RGB = 0, GRAY = 1, INDEXED = 2 }
BlendMode = setmetatable({}, { __index = function() return 0 end })
AniDir = { FORWARD = 0, REVERSE = 1, PING_PONG = 2 }
app = { fs = { pathSeparator = "/" } }

function layer(fields, sprite)
  fields.isGroup = fields.layers ~= nil
  fields.sprite = sprite
  fields.data = fields.data or ""
  local object = strict("Layer", fields)
  for _, child in ipairs(fields.layers or {}) do rawset(child, "parent", object) end
  return object
end
function sprite(build)
  local fields = {}
  local object = strict("Sprite", fields)
  fields.layers = build(object)
  for _, top in ipairs(fields.layers) do rawset(top, "parent", object) end
  return object
end
`;

let lua: LuaEngine;

beforeAll(async () => {
  lua = await new LuaFactory().createEngine();
  await lua.doString(STRICT_ASEPRITE);
  const util = readFileSync(join(import.meta.dir, "..", "aseprite-plugin", "lib", "util.lua"), "utf8");
  await lua.doString(`util = (function() ${util}\nend)()`);
  await lua.doString(`
    art = sprite(function(s)
      return {
        layer({ name = "sky" }, s),
        layer({ name = "hero", layers = { layer({ name = "hair" }, s), layer({ name = "arm" }, s) } }, s),
        layer({ name = "hair" }, s),
      }
    end)`);
});

afterAll(() => lua.global.close());

describe("plugin Lua under Aseprite's strict object rules", () => {
  test("finds top-level and grouped layers by name or path", async () => {
    const found = await lua.doString(`
      local function path(name) return util.layerPath(util.findLayerByName(art.layers, name)) end
      return path("sky") .. " " .. path("arm") .. " " .. path("hero/hair") .. " " .. path("hair")`);
    expect(found).toBe("sky hero/arm hero/hair hair");
  });

  test("a decoded mask limits which pixels may change", async () => {
    const allowed = await lua.doString(`
      local allows = util.allows(request({ clipMask = { { x = 1, y = 2 } } }))
      return tostring(allows(1, 2)) .. " " .. tostring(allows(0, 0))`);
    expect(allowed).toBe("true false");
  });

  test("reference and guide layers are recognised after a JSON round trip", async () => {
    const roles = await lua.doString(`
      local function marked(role)
        local target = { name = "x" }
        util.markLayer(target, role)
        return layer({ name = "x", data = target.data }, art)
      end
      return tostring(util.isHelperLayer(marked("reference"))) .. " "
        .. tostring(util.isHelperLayer(marked("guide"))) .. " "
        .. tostring(util.isReferenceLayer(marked("guide"))) .. " "
        .. tostring(util.isHelperLayer(util.findLayerByName(art.layers, "sky")))`);
    expect(roles).toBe("true true false false");
  });

  test("error text drops Lua file prefixes, including nested ones", async () => {
    const text = await lua.doString(
      `return util.errorText("C:\\\\a b\\\\handlers.lua:57: C:\\\\a b\\\\util.lua:163: Layer not found: x")`,
    );
    expect(text).toBe("Layer not found: x");
  });
});
