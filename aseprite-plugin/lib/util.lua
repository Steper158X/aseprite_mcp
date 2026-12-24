local util = {}

-- Aseprite's json.decode returns userdata, so request data is never a plain table.
function util.isTableLike(v)
  local t = type(v)
  return t == "table" or t == "userdata"
end

-- Drop the "C:\\...\\util.lua:163: " prefixes that error() and rethrows add.
function util.errorText(err)
  local text = tostring(err)
  local stripped = text:match("^[^\n]-%.lua:%d+: (.*)$")
  while stripped do
    text = stripped
    stripped = text:match("^[^\n]-%.lua:%d+: (.*)$")
  end
  return text
end

function util.parseColor(hex)
  if type(hex) ~= "string" then
    error("Color must be a hex string (#RRGGBB or #RRGGBBAA)")
  end
  local r, g, b, a
  local r6, g6, b6 = hex:match("^#(%x%x)(%x%x)(%x%x)$")
  if r6 then
    r = tonumber(r6, 16)
    g = tonumber(g6, 16)
    b = tonumber(b6, 16)
    a = 255
  else
    local r8, g8, b8, a8 = hex:match("^#(%x%x)(%x%x)(%x%x)(%x%x)$")
    if not r8 then
      error("Invalid hex color: " .. hex .. " (expected #RRGGBB or #RRGGBBAA)")
    end
    r = tonumber(r8, 16)
    g = tonumber(g8, 16)
    b = tonumber(b8, 16)
    a = tonumber(a8, 16)
  end
  return { r = r, g = g, b = b, a = a }
end

function util.nearestPaletteIndex(sprite, r, g, b, a)
  if a == 0 then
    return sprite.transparentColor
  end
  local pal = sprite.palettes[1]
  if not pal or #pal == 0 then
    return sprite.transparentColor
  end
  local bestIdx = 0
  local bestDist = math.huge
  for i = 0, #pal - 1 do
    if i ~= sprite.transparentColor or #pal == 1 then
      local c = pal:getColor(i)
      local dr = c.red - r
      local dg = c.green - g
      local db = c.blue - b
      local dist = dr * dr + dg * dg + db * db
      if dist < bestDist then
        bestDist = dist
        bestIdx = i
      end
    end
  end
  return bestIdx
end

function util.pixelValue(sprite, hex)
  local c = util.parseColor(hex)
  if sprite.colorMode == ColorMode.RGB then
    return app.pixelColor.rgba(c.r, c.g, c.b, c.a)
  elseif sprite.colorMode == ColorMode.GRAY then
    local luma = math.floor(0.299 * c.r + 0.587 * c.g + 0.114 * c.b + 0.5)
    return app.pixelColor.graya(luma, c.a)
  elseif sprite.colorMode == ColorMode.INDEXED then
    return util.nearestPaletteIndex(sprite, c.r, c.g, c.b, c.a)
  else
    error("Unsupported sprite colorMode: " .. tostring(sprite.colorMode))
  end
end

-- Walk down from the sprite. Reading layer.parent.isGroup instead would raise at the
-- top level, where the parent is the Sprite and Aseprite rejects unknown fields.
local function eachLayerPath(layers, fn, prefix)
  for _, layer in ipairs(layers) do
    local path = prefix and (prefix .. "/" .. layer.name) or layer.name
    fn(layer, path)
    if layer.isGroup then
      eachLayerPath(layer.layers, fn, path)
    end
  end
end

function util.layerPath(layer)
  local found = layer.name
  eachLayerPath(layer.sprite.layers, function(candidate, path)
    if candidate == layer then
      found = path
    end
  end)
  return found
end

function util.layerNameTaken(layers, name)
  local function walk(list)
    for _, layer in ipairs(list) do
      if layer.name == name then
        return true
      end
      if layer.isGroup and walk(layer.layers) then
        return true
      end
    end
    return false
  end
  return walk(layers)
end

function util.findLayerByName(layers, name)
  local matches = {}
  local exact = {}
  eachLayerPath(layers, function(layer, path)
    if path == name then
      table.insert(exact, layer)
    end
    if path == name or layer.name == name then
      table.insert(matches, layer)
    end
  end)
  -- A full path beats a bare name, so a root "hair" wins over "body/hair".
  if #exact == 1 then
    matches = exact
  end

  if #matches == 0 then
    return nil
  end
  if #matches > 1 then
    error('Ambiguous layer "' .. tostring(name) .. '". Use a path like Group/Name.')
  end
  return matches[1]
end

function util.resolveFrame(sprite, frameNum)
  if frameNum == nil then
    return app.frame or sprite.frames[1]
  end
  if type(frameNum) ~= "number" or math.floor(frameNum) ~= frameNum then
    error("frame must be a 1-based integer")
  end
  if frameNum < 1 or frameNum > #sprite.frames then
    error(string.format("frame out of range: %d (1..%d)", math.floor(frameNum), #sprite.frames))
  end
  return sprite.frames[frameNum]
end

function util.resolveTarget(params)
  local sprite = app.activeSprite or app.sprite
  if not sprite then
    error("No active sprite — open or create one")
  end

  local layer
  if params and params.layer ~= nil then
    layer = util.findLayerByName(sprite.layers, tostring(params.layer))
    if not layer then
      error("Layer not found: " .. tostring(params.layer))
    end
  else
    layer = app.layer
    if not layer then
      error("No active layer")
    end
  end

  if layer.isGroup then
    error("Target layer is a group layer: " .. layer.name)
  end
  if layer.isTilemap then
    error("tilemap layers not supported")
  end
  if not layer.isEditable then
    error("Target layer is locked or not editable: " .. layer.name)
  end

  local frame = util.resolveFrame(sprite, params and params.frame or nil)
  if not frame then
    error("No active frame")
  end

  return sprite, layer, frame
end

function util.canvasCopy(sprite, layer, frame)
  local img = Image(sprite.spec)
  local cel = layer:cel(frame.frameNumber)
  if cel then
    img:drawImage(cel.image, cel.position)
  end
  return img, cel
end

function util.pixelVisible(sprite, pixel)
  if sprite.colorMode == ColorMode.INDEXED then
    return pixel ~= sprite.transparentColor
  elseif sprite.colorMode == ColorMode.GRAY then
    return app.pixelColor.grayaA(pixel) > 0
  else
    return app.pixelColor.rgbaA(pixel) > 0
  end
end

-- Trim to non-transparent bounds and assign a new Image so linked cels stay independent.
function util.commitCanvas(sprite, layer, frame, img, cel)
  local w = img.width
  local h = img.height
  local minX, minY = w, h
  local maxX, maxY = -1, -1
  for y = 0, h - 1 do
    for x = 0, w - 1 do
      if util.pixelVisible(sprite, img:getPixel(x, y)) then
        if x < minX then minX = x end
        if y < minY then minY = y end
        if x > maxX then maxX = x end
        if y > maxY then maxY = y end
      end
    end
  end

  if maxX < 0 then
    if cel then
      sprite:deleteCel(cel)
    end
    return
  end

  local tw = maxX - minX + 1
  local th = maxY - minY + 1
  local trimmed = Image(tw, th, img.colorMode)
  for y = 0, th - 1 do
    for x = 0, tw - 1 do
      trimmed:drawPixel(x, y, img:getPixel(minX + x, minY + y))
    end
  end

  local fresh = Image(trimmed)
  if cel then
    cel.image = fresh
    cel.position = Point(minX, minY)
  else
    sprite:newCel(layer, frame, fresh, Point(minX, minY))
  end
end

function util.colorModeName(cm)
  if cm == ColorMode.RGB then
    return "rgb"
  elseif cm == ColorMode.GRAY then
    return "gray"
  elseif cm == ColorMode.INDEXED then
    return "indexed"
  end
  return tostring(cm)
end

function util.parseColorMode(name)
  if name == nil or name == "rgb" then
    return ColorMode.RGB
  elseif name == "gray" then
    return ColorMode.GRAY
  elseif name == "indexed" then
    return ColorMode.INDEXED
  end
  error("Invalid colorMode: " .. tostring(name) .. " (expected rgb, gray, or indexed)")
end

function util.serializeLayers(layers, prefix)
  prefix = prefix or ""
  local out = {}
  for i, layer in ipairs(layers) do
    local path = prefix == "" and layer.name or (prefix .. "/" .. layer.name)
    local entry = {
      name = layer.name,
      path = path,
      stackIndex = layer.stackIndex or (i - 1),
      visible = layer.isVisible,
      opacity = layer.opacity,
      isGroup = layer.isGroup,
      isEditable = layer.isEditable,
      isTilemap = layer.isTilemap,
    }
    if layer.isGroup then
      entry.layers = util.serializeLayers(layer.layers, path)
    end
    table.insert(out, entry)
  end
  return out
end

function util.layerMarker(layer)
  if type(layer.data) ~= "string" or layer.data == "" then
    return nil
  end
  local ok, decoded = pcall(json.decode, layer.data)
  if not ok or not util.isTableLike(decoded) or not util.isTableLike(decoded.asepriteMcp) then
    return nil
  end
  return decoded.asepriteMcp
end

function util.isReferenceLayer(layer)
  local marker = util.layerMarker(layer)
  return marker ~= nil and marker.role == "reference"
end

function util.markLayer(layer, role)
  layer.data = json.encode({ asepriteMcp = { role = role } })
end

-- References and drawing guides help while drawing and are not part of the art.
function util.isHelperLayer(layer)
  local marker = util.layerMarker(layer)
  return marker ~= nil and (marker.role == "reference" or marker.role == "guide")
end

function util.eachLayer(layers, fn)
  for _, layer in ipairs(layers) do
    fn(layer)
    if layer.isGroup then
      util.eachLayer(layer.layers, fn)
    end
  end
end

function util.allows(params)
  local rect = params and params.clipRect
  local mask = nil
  if params and util.isTableLike(params.clipMask) then
    mask = {}
    for _, p in ipairs(params.clipMask) do
      if util.isTableLike(p) and type(p.x) == "number" and type(p.y) == "number" then
        mask[math.floor(p.x) .. ":" .. math.floor(p.y)] = true
      end
    end
  end
  if not rect and not mask then
    return function()
      return true
    end
  end
  return function(x, y)
    if rect then
      local rx = math.floor(rect.x or 0)
      local ry = math.floor(rect.y or 0)
      local rw = math.floor(rect.width or 0)
      local rh = math.floor(rect.height or 0)
      if x < rx or y < ry or x >= rx + rw or y >= ry + rh then
        return false
      end
    end
    if mask and not mask[x .. ":" .. y] then
      return false
    end
    return true
  end
end

-- Helper layers stay in the .aseprite file and on screen, and drop out of exports.
function util.withHelpersHidden(sprite, fn)
  local hidden = {}
  util.eachLayer(sprite.layers, function(layer)
    if util.isHelperLayer(layer) and layer.isVisible then
      layer.isVisible = false
      table.insert(hidden, layer)
    end
  end)
  local ok, result = pcall(fn)
  for _, layer in ipairs(hidden) do
    layer.isVisible = true
  end
  if not ok then
    error(result)
  end
  return result
end

function util.aniDirName(dir)
  if AniDir and dir == AniDir.REVERSE then
    return "reverse"
  end
  if AniDir and dir == AniDir.PING_PONG then
    return "pingpong"
  end
  return "forward"
end

function util.parseAniDir(name)
  if name == nil or name == "forward" then
    return AniDir.FORWARD
  elseif name == "reverse" then
    return AniDir.REVERSE
  elseif name == "pingpong" or name == "ping-pong" then
    return AniDir.PING_PONG
  end
  error("Invalid aniDir: " .. tostring(name) .. " (expected forward, reverse, or pingpong)")
end

function util.frameNumber(frame)
  if type(frame) == "number" then
    return math.floor(frame)
  end
  if util.isTableLike(frame) and type(frame.frameNumber) == "number" then
    return math.floor(frame.frameNumber)
  end
  return nil
end

function util.serializeTags(sprite)
  local tags = {}
  if not sprite.tags then
    return tags
  end
  for _, tag in ipairs(sprite.tags) do
    table.insert(tags, {
      name = tag.name,
      fromFrame = util.frameNumber(tag.fromFrame),
      toFrame = util.frameNumber(tag.toFrame),
      aniDir = util.aniDirName(tag.aniDir),
      repeats = tag.repeats,
    })
  end
  return tags
end

function util.findTag(sprite, name)
  if not sprite.tags then
    return nil
  end
  for _, tag in ipairs(sprite.tags) do
    if tag.name == name then
      return tag
    end
  end
  return nil
end

function util.normalizePath(p)
  if type(p) ~= "string" then
    return p
  end
  return p:gsub("/", app.fs.pathSeparator)
end

function util.colorToHex(c)
  return string.format("#%02x%02x%02x%02x", c.red, c.green, c.blue, c.alpha)
end

local BLEND_MODES = {
  normal = BlendMode.NORMAL,
  multiply = BlendMode.MULTIPLY,
  screen = BlendMode.SCREEN,
  overlay = BlendMode.OVERLAY,
  darken = BlendMode.DARKEN,
  lighten = BlendMode.LIGHTEN,
  color_dodge = BlendMode.COLOR_DODGE,
  color_burn = BlendMode.COLOR_BURN,
  hard_light = BlendMode.HARD_LIGHT,
  soft_light = BlendMode.SOFT_LIGHT,
  difference = BlendMode.DIFFERENCE,
  exclusion = BlendMode.EXCLUSION,
  hue = BlendMode.HSL_HUE,
  saturation = BlendMode.HSL_SATURATION,
  color = BlendMode.HSL_COLOR,
  luminosity = BlendMode.HSL_LUMINOSITY,
  addition = BlendMode.ADDITION,
  subtract = BlendMode.SUBTRACT,
  divide = BlendMode.DIVIDE,
}

function util.parseBlendMode(name)
  if type(name) ~= "string" then
    error("blendMode must be a string")
  end
  local bm = BLEND_MODES[name:lower()]
  if not bm then
    error("Unknown blendMode: " .. name)
  end
  return bm
end

function util.copyLayerCelsToFrame(sprite, layers, srcFrameNum, dstFrame)
  for _, l in ipairs(layers) do
    if l.isGroup then
      util.copyLayerCelsToFrame(sprite, l.layers, srcFrameNum, dstFrame)
    elseif not l.isTilemap then
      local cel = l:cel(srcFrameNum)
      if cel then
        sprite:newCel(l, dstFrame, Image(cel.image), cel.position)
      end
    end
  end
end

function util.pixelToHex(sprite, pv)
  local pc = app.pixelColor
  if sprite.colorMode == ColorMode.RGB then
    return string.format("#%02x%02x%02x%02x", pc.rgbaR(pv), pc.rgbaG(pv), pc.rgbaB(pv), pc.rgbaA(pv))
  elseif sprite.colorMode == ColorMode.GRAY then
    local v = pc.grayaV(pv)
    local a = pc.grayaA(pv)
    return string.format("#%02x%02x%02x%02x", v, v, v, a)
  elseif sprite.colorMode == ColorMode.INDEXED then
    if pv == sprite.transparentColor then
      return "#00000000"
    end
    local pal = sprite.palettes[1]
    if pal and pv >= 0 and pv < #pal then
      return util.colorToHex(pal:getColor(pv))
    end
    return "#00000000"
  end
  error("Unsupported sprite colorMode: " .. tostring(sprite.colorMode))
end

function util.refresh()
  if app.isUIAvailable then
    app.refresh()
  end
end

return util
