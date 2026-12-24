return function(util)
  local handlers = {}

  -- Aseprite asks the user to trust each Lua file that writes, so every image write stays in this one.
  -- An indexed Image carries no palette. Without one it is saved with Aseprite's default colors.
  local function saveImage(sprite, img, path)
    if sprite.colorMode == ColorMode.INDEXED then
      return img:saveAs { filename = path, palette = sprite.palettes[1] }
    end
    return img:saveAs(path)
  end

  function handlers.ping(_params)
    local sprite = app.activeSprite or app.sprite
    return {
      pong = true,
      aseprite = tostring(app.version),
      apiVersion = app.apiVersion,
      hasActiveSprite = (sprite ~= nil),
    }
  end

  function handlers.get_sprite_info(_params)
    local sprite = app.activeSprite or app.sprite
    if not sprite then
      error("No active sprite — open or create one")
    end

    local frames = {}
    for i, f in ipairs(sprite.frames) do
      table.insert(frames, {
        frameNumber = i,
        durationMs = math.floor(f.duration * 1000 + 0.5),
      })
    end

    local pal = sprite.palettes[1]
    local activeLayer = app.layer
    local activeFrame = app.frame

    return {
      filename = sprite.filename,
      width = sprite.width,
      height = sprite.height,
      colorMode = util.colorModeName(sprite.colorMode),
      layers = util.serializeLayers(sprite.layers),
      framesCount = #sprite.frames,
      frames = frames,
      activeLayer = activeLayer and activeLayer.name or nil,
      activeFrame = activeFrame and activeFrame.frameNumber or 1,
      paletteSize = pal and #pal or 0,
      tags = util.serializeTags(sprite),
    }
  end

  function handlers.new_sprite(params)
    local w = params and params.width
    local h = params and params.height
    if type(w) ~= "number" or type(h) ~= "number" or w < 1 or h < 1 then
      error("width and height must be positive integers")
    end
    local cm = util.parseColorMode(params and params.colorMode)
    local sprite = Sprite(math.floor(w), math.floor(h), cm)
    app.activeSprite = sprite
    util.refresh()
    return handlers.get_sprite_info({})
  end

  function handlers.draw_pixels(params)
    if not params or not util.isTableLike(params.pixels) then
      error("pixels array is required")
    end
    local count = #params.pixels
    if count > 20000 then
      error("Too many pixels in a single call (" .. tostring(count) .. " > 20000)")
    end

    local sprite, layer, frame = util.resolveTarget(params)
    local img, cel = util.canvasCopy(sprite, layer, frame)
    local colorCache = {}
    local drawn = 0
    local skipped = 0
    local w = sprite.width
    local h = sprite.height
    local allows = util.allows(params)

    for _, p in ipairs(params.pixels) do
      local px = math.floor(p.x)
      local py = math.floor(p.y)
      local hex = p.color
      local pv = colorCache[hex]
      if pv == nil then
        pv = util.pixelValue(sprite, hex)
        colorCache[hex] = pv
      end

      if px >= 0 and px < w and py >= 0 and py < h and allows(px, py) then
        img:drawPixel(px, py, pv)
        drawn = drawn + 1
      else
        skipped = skipped + 1
      end
    end

    app.transaction("MCP: draw_pixels", function()
      util.commitCanvas(sprite, layer, frame, img, cel)
    end)
    util.refresh()

    return {
      drawn = drawn,
      skipped = skipped,
      layer = layer.name,
      frame = frame.frameNumber,
    }
  end

  function handlers.fill_area(params)
    if not params or type(params.x) ~= "number" or type(params.y) ~= "number" then
      error("x and y coordinates are required")
    end
    local sprite, layer, frame = util.resolveTarget(params)
    local sx = math.floor(params.x)
    local sy = math.floor(params.y)
    local w = sprite.width
    local h = sprite.height

    if sx < 0 or sx >= w or sy < 0 or sy >= h then
      error("Seed point (" .. tostring(sx) .. ", " .. tostring(sy) .. ") is out of canvas bounds")
    end

    local img, cel = util.canvasCopy(sprite, layer, frame)
    local allows = util.allows(params)
    if not allows(sx, sy) then
      error("Seed is outside the selection, rect, or mask")
    end
    local targetVal = img:getPixel(sx, sy)
    local fillVal = util.pixelValue(sprite, params.color)

    if targetVal == fillVal then
      return {
        filled = 0,
        layer = layer.name,
        frame = frame.frameNumber,
      }
    end

    img:drawPixel(sx, sy, fillVal)
    local filled = 1
    local maxFill = w * h
    local stack = { sx, sy }
    local top = 2

    while top > 0 do
      local cy = stack[top]
      local cx = stack[top - 1]
      top = top - 2

      if cx + 1 < w and allows(cx + 1, cy) and img:getPixel(cx + 1, cy) == targetVal then
        img:drawPixel(cx + 1, cy, fillVal)
        filled = filled + 1
        if filled > maxFill then
          error("fill_area exceeded canvas pixel budget")
        end
        top = top + 2
        stack[top - 1] = cx + 1
        stack[top] = cy
      end
      if cx - 1 >= 0 and allows(cx - 1, cy) and img:getPixel(cx - 1, cy) == targetVal then
        img:drawPixel(cx - 1, cy, fillVal)
        filled = filled + 1
        if filled > maxFill then
          error("fill_area exceeded canvas pixel budget")
        end
        top = top + 2
        stack[top - 1] = cx - 1
        stack[top] = cy
      end
      if cy + 1 < h and allows(cx, cy + 1) and img:getPixel(cx, cy + 1) == targetVal then
        img:drawPixel(cx, cy + 1, fillVal)
        filled = filled + 1
        if filled > maxFill then
          error("fill_area exceeded canvas pixel budget")
        end
        top = top + 2
        stack[top - 1] = cx
        stack[top] = cy + 1
      end
      if cy - 1 >= 0 and allows(cx, cy - 1) and img:getPixel(cx, cy - 1) == targetVal then
        img:drawPixel(cx, cy - 1, fillVal)
        filled = filled + 1
        if filled > maxFill then
          error("fill_area exceeded canvas pixel budget")
        end
        top = top + 2
        stack[top - 1] = cx
        stack[top] = cy - 1
      end
    end

    app.transaction("MCP: fill_area", function()
      util.commitCanvas(sprite, layer, frame, img, cel)
    end)
    util.refresh()

    return {
      filled = filled,
      layer = layer.name,
      frame = frame.frameNumber,
    }
  end

  function handlers.clear(params)
    local sprite, layer, frame = util.resolveTarget(params)
    local cel = layer:cel(frame.frameNumber)

    local r = params and params.rect
    if not util.isTableLike(r) and params and util.isTableLike(params.clipMask) then
      r = { x = 0, y = 0, width = sprite.width, height = sprite.height }
    end
    if util.isTableLike(r) then
      if type(r.x) ~= "number" or type(r.y) ~= "number" or type(r.width) ~= "number" or type(r.height) ~= "number" then
        error("rect must contain numeric x, y, width, height")
      end
      local x0 = math.max(0, math.floor(r.x))
      local y0 = math.max(0, math.floor(r.y))
      local x1 = math.min(sprite.width - 1, math.floor(r.x) + math.floor(r.width) - 1)
      local y1 = math.min(sprite.height - 1, math.floor(r.y) + math.floor(r.height) - 1)

      if cel and x0 <= x1 and y0 <= y1 then
        local img
        img, cel = util.canvasCopy(sprite, layer, frame)
        local allows = util.allows(params)
        local transp = (sprite.colorMode == ColorMode.INDEXED) and sprite.transparentColor or 0
        for py = y0, y1 do
          for px = x0, x1 do
            if allows(px, py) then
              img:drawPixel(px, py, transp)
            end
          end
        end
        app.transaction("MCP: clear", function()
          util.commitCanvas(sprite, layer, frame, img, cel)
        end)
      end
    elseif cel then
      app.transaction("MCP: clear", function()
        sprite:deleteCel(cel)
      end)
    end

    util.refresh()
    return {
      cleared = true,
      layer = layer.name,
      frame = frame.frameNumber,
    }
  end

  function handlers.set_colors(params)
    if not params or (params.fg == nil and params.bg == nil) then
      error("Provide at least one of fg or bg hex color")
    end
    if params.fg ~= nil then
      local c = util.parseColor(params.fg)
      app.fgColor = Color { r = c.r, g = c.g, b = c.b, a = c.a }
    end
    if params.bg ~= nil then
      local c = util.parseColor(params.bg)
      app.bgColor = Color { r = c.r, g = c.g, b = c.b, a = c.a }
    end
    util.refresh()

    local fg = app.fgColor
    local bg = app.bgColor
    return {
      fg = string.format("#%02x%02x%02x%02x", fg.red, fg.green, fg.blue, fg.alpha),
      bg = string.format("#%02x%02x%02x%02x", bg.red, bg.green, bg.blue, bg.alpha),
    }
  end

  function handlers.undo(_params)
    app.undo()
    util.refresh()
    return { undone = true }
  end

  function handlers.redo(_params)
    app.redo()
    util.refresh()
    return { redone = true }
  end

  function handlers.render_preview(params)
    local sprite = app.activeSprite or app.sprite
    if not sprite then
      error("No active sprite — open or create one")
    end
    if not params or type(params.path) ~= "string" or params.path == "" then
      error("path is required")
    end

    local frame = util.resolveFrame(sprite, params.frame)
    if not frame then
      error("No active frame")
    end

    local img
    if params.layer ~= nil then
      local layer = util.findLayerByName(sprite.layers, tostring(params.layer))
      if not layer then
        error("Layer not found: " .. tostring(params.layer))
      end
      if layer.isGroup then
        error("Target layer is a group layer: " .. layer.name)
      end
      if layer.isTilemap then
        error("tilemap layers not supported")
      end
      img = util.canvasCopy(sprite, layer, frame)
    else
      img = Image(sprite.spec)
      img:drawSprite(sprite, frame)
    end

    local spriteW = sprite.width
    local spriteH = sprite.height
    local cropX, cropY, cropW, cropH = nil, nil, nil, nil
    local hasCrop = params.x ~= nil or params.y ~= nil or params.width ~= nil or params.height ~= nil
    if hasCrop then
      if type(params.x) ~= "number" or type(params.y) ~= "number"
         or type(params.width) ~= "number" or type(params.height) ~= "number" then
        error("x, y, width, and height are all required to crop a preview")
      end
      cropX = math.floor(params.x)
      cropY = math.floor(params.y)
      local cw = math.floor(params.width)
      local ch = math.floor(params.height)
      cropW = cw
      cropH = ch
      if cw < 1 or ch < 1 then
        error("preview crop width and height must be positive")
      end
      if cropX < 0 or cropY < 0 or cropX + cw > spriteW or cropY + ch > spriteH then
        error("preview crop is outside the sprite")
      end
      local cropped = Image(cw, ch, sprite.colorMode)
      for py = 0, ch - 1 do
        for px = 0, cw - 1 do
          cropped:drawPixel(px, py, img:getPixel(cropX + px, cropY + py))
        end
      end
      img = cropped
    end

    local tileN = 1
    if params.tile ~= nil then
      if type(params.tile) ~= "number" then
        error("tile must be an integer")
      end
      tileN = math.floor(params.tile)
      if tileN < 2 or tileN > 4 then
        error("tile repeat must be from 2 to 4")
      end
      local sw = img.width
      local sh = img.height
      if sw * tileN > 2048 or sh * tileN > 2048 then
        error("tiled preview is too large; pass a smaller rect")
      end
      local src = img
      local tiled = Image(sw * tileN, sh * tileN, sprite.colorMode)
      for ty = 0, tileN - 1 do
        for tx = 0, tileN - 1 do
          tiled:drawImage(src, Point(tx * sw, ty * sh))
        end
      end
      img = tiled
    end

    local w = img.width
    local h = img.height
    local maxDim = math.max(w, h)
    local target = tonumber(params.maxSize) or 1024
    if target < 1 then
      error("maxSize must be a positive integer")
    end
    target = math.floor(target)
    local scale = 1

    if params.scale ~= nil then
      if type(params.scale) ~= "number" or params.scale < 1 then
        error("scale must be a positive integer")
      end
      scale = math.floor(params.scale)
    elseif maxDim > target and maxDim > 0 then
      scale = target / maxDim
    elseif maxDim > 0 and maxDim < target then
      scale = math.max(1, math.floor(target / maxDim))
    end

    local outW = math.max(1, math.floor(w * scale + 0.5))
    local outH = math.max(1, math.floor(h * scale + 0.5))
    if params.scale == nil and math.max(outW, outH) > target and maxDim > 0 then
      scale = target / maxDim
      outW = math.max(1, math.floor(w * scale + 0.5))
      outH = math.max(1, math.floor(h * scale + 0.5))
    end

    if outW ~= w or outH ~= h then
      img:resize{ width = outW, height = outH, method = "nearest" }
    end

    if params.grid == true then
      local step = math.floor(tonumber(scale) or 0)
      if step >= 2 then
        local pc = app.pixelColor
        local mode = sprite.colorMode
        local indexedMark = nil
        if mode == ColorMode.INDEXED then
          local pal = sprite.palettes[1]
          local size = pal and #pal or 0
          for i = 0, size - 1 do
            if i ~= sprite.transparentColor then
              indexedMark = i
              break
            end
          end
        end
        if mode ~= ColorMode.INDEXED or indexedMark ~= nil then
          local function paint(x, y)
            if mode == ColorMode.RGB then
              local pv = img:getPixel(x, y)
              local a = pc.rgbaA(pv)
              local r = math.floor(pc.rgbaR(pv) * 0.55)
              local g = math.floor(pc.rgbaG(pv) * 0.55)
              local b = math.floor(pc.rgbaB(pv) * 0.55)
              if a == 0 then
                r, g, b, a = 48, 48, 58, 255
              end
              img:drawPixel(x, y, pc.rgba(r, g, b, a))
            elseif mode == ColorMode.GRAY then
              local pv = img:getPixel(x, y)
              local v = math.floor(pc.grayaV(pv) * 0.55)
              local a = pc.grayaA(pv)
              if a == 0 then
                v, a = 48, 255
              end
              img:drawPixel(x, y, pc.graya(v, a))
            else
              img:drawPixel(x, y, indexedMark)
            end
          end
          for y = 0, img.height - 1, step do
            for x = 0, img.width - 1 do
              paint(x, y)
            end
          end
          for x = 0, img.width - 1, step do
            for y = 0, img.height - 1 do
              paint(x, y)
            end
          end
        end
      end
    end

    saveImage(sprite, img, params.path)

    local result = {
      path = params.path,
      width = img.width,
      height = img.height,
      spriteWidth = spriteW,
      spriteHeight = spriteH,
      scale = scale,
      frame = frame.frameNumber,
    }
    if cropX ~= nil then
      result.cropX = cropX
      result.cropY = cropY
      result.cropWidth = cropW
      result.cropHeight = cropH
    end
    if tileN > 1 then
      result.tile = tileN
    end
    return result
  end

  function handlers.list_sprites(_params)
    local active = app.activeSprite or app.sprite
    local sprites = {}
    for i, s in ipairs(app.sprites) do
      table.insert(sprites, {
        index = i,
        filename = s.filename,
        width = s.width,
        height = s.height,
        colorMode = util.colorModeName(s.colorMode),
        active = (s == active),
      })
    end
    return { sprites = sprites }
  end

  function handlers.set_active_sprite(params)
    if not params or (params.index == nil and params.filename == nil) then
      error("Provide index (1-based) or filename")
    end
    local target = nil
    if params.index ~= nil then
      local idx = math.floor(params.index)
      if idx < 1 or idx > #app.sprites then
        error("Sprite index out of range: " .. tostring(idx))
      end
      target = app.sprites[idx]
    elseif params.filename ~= nil then
      local needle = tostring(params.filename)
      for _, s in ipairs(app.sprites) do
        if s.filename == needle or app.fs.fileName(s.filename) == needle then
          target = s
          break
        end
      end
      if not target then
        error("Sprite not found: " .. needle)
      end
    end
    app.activeSprite = target
    util.refresh()
    return handlers.get_sprite_info({})
  end

  function handlers.open_sprite(params)
    if not params or type(params.path) ~= "string" or params.path == "" then
      error("path is required")
    end
    local norm = util.normalizePath(params.path)
    if not app.fs.isFile(norm) then
      error("File not found: " .. norm)
    end
    local sprite = app.open(norm)
    if not sprite then
      error("Failed to open sprite: " .. norm)
    end
    app.activeSprite = sprite
    util.refresh()
    return handlers.get_sprite_info({})
  end

  -- Aseprite reports nothing for an unknown extension, so an existing file there looked saved.
  local SAVE_EXTENSIONS = {}
  for ext in ("ase aseprite png gif webp jpg jpeg bmp tga svg css ico pcx pcc qoi fli flc"):gmatch("%S+") do
    SAVE_EXTENSIONS[ext] = true
  end

  -- ui=false hides the file picker only. Format option windows (GIF Options,
  -- JPEG quality, WebP, TGA) open whenever the matching show_alert preference
  -- is on and the GUI is available. The tags/duration warning is a separate alert.
  local function withoutExportDialogs(loop, export)
    if not app.preferences then
      return export()
    end
    local saved = {}
    local function setOption(sectionName, key, value)
      local section = app.preferences[sectionName]
      local previous = section[key]
      section[key] = value
      saved[#saved + 1] = { section = section, key = key, value = previous }
    end
    local function restore()
      for i = #saved, 1, -1 do
        local item = saved[i]
        item.section[item.key] = item.value
      end
    end
    local prepared, prepErr = pcall(function()
      setOption("gif", "show_alert", false)
      setOption("gif", "loop", loop)
      setOption("jpeg", "show_alert", false)
      setOption("webp", "show_alert", false)
      setOption("webp", "loop", loop)
      setOption("tga", "show_alert", false)
      setOption("css", "show_alert", false)
      setOption("svg", "show_alert", false)
      setOption("save_file", "show_file_format_doesnt_support_alert", false)
      setOption("save_file", "show_export_animation_in_sequence_alert", false)
    end)
    if not prepared then
      pcall(restore)
      error(prepErr)
    end
    local ok, result = pcall(export)
    local restored, restoreErr = pcall(restore)
    if not ok then
      error(result)
    end
    if not restored then
      error(restoreErr)
    end
    return result
  end

  function handlers.save_sprite(params)
    local sprite = app.activeSprite or app.sprite
    if not sprite then
      error("No active sprite — open or create one")
    end
    local rawPath = params and params.path or nil
    local targetPath = (type(rawPath) == "string" and rawPath ~= "") and util.normalizePath(rawPath) or sprite.filename
    if type(targetPath) ~= "string" or targetPath == "" or targetPath == "Sprite" then
      error("No file path specified for unsaved sprite")
    end
    local ext = app.fs.fileExtension(targetPath):lower()
    if not SAVE_EXTENSIONS[ext] then
      error('Cannot save as ".' .. ext .. '". Use .aseprite, .png, .gif, .webp, .jpg, .bmp, .tga, .svg, .css, .ico, .pcx, or .qoi.')
    end
    local dir = app.fs.filePath(targetPath)
    if dir and dir ~= "" then
      pcall(app.fs.makeAllDirectories, dir)
    end
    local isAse = (ext == "aseprite" or ext == "ase")
    local copyOnly = params and params.copyOnly
    local previousName = sprite.filename
    local frameNumber = params and params.frame or nil
    if frameNumber ~= nil and type(frameNumber) ~= "number" then
      error("frame must be a 1-based frame number")
    end
    local loop = true
    if params and params.loop ~= nil then
      if type(params.loop) ~= "boolean" then
        error("loop must be a boolean")
      end
      loop = params.loop
    end

    local function restoreName()
      if sprite.filename ~= previousName then
        sprite.filename = previousName
      end
    end

    local function wrote(path)
      return app.fs.isFile(path)
    end

    return withoutExportDialogs(loop, function()
      -- Saving the aseprite document itself is allowed to rename it.
      if isAse and not copyOnly then
        local ok = sprite:saveAs(targetPath)
        if not ok and not wrote(targetPath) then
          error("Failed to save sprite to: " .. targetPath)
        end
        return { path = targetPath, saved = true, frames = "document" }
      end

      -- One raster frame never asks about tags and never renames the document.
      -- jpg/jpeg/tga still have format-option dialogs, so this stays inside the guard.
      local singleFrame = ext == "png" or ext == "jpg" or ext == "jpeg" or ext == "bmp" or ext == "tga" or frameNumber ~= nil
      if singleFrame and not isAse then
        local index = frameNumber and math.floor(frameNumber) or (app.activeFrame and app.activeFrame.frameNumber) or 1
        if index < 1 or index > #sprite.frames then
          error("frame out of range: " .. tostring(index))
        end
        local img = Image(sprite.spec)
        util.withHelpersHidden(sprite, function()
          img:drawSprite(sprite, index)
        end)
        local ok = saveImage(sprite, img, targetPath)
        restoreName()
        if not ok and not wrote(targetPath) then
          error("Failed to export frame to: " .. targetPath)
        end
        return { path = targetPath, saved = true, frames = "single", frame = index }
      end

      if not app.command or not app.command.SaveFileCopyAs then
        error("This Aseprite build cannot export without a dialog")
      end
      util.withHelpersHidden(sprite, function()
        app.command.SaveFileCopyAs({ ui = false, filename = targetPath })
      end)
      restoreName()
      if not wrote(targetPath) then
        error("Failed to export to: " .. targetPath)
      end
      return { path = targetPath, saved = true, frames = "all", loop = loop }
    end)
  end

  function handlers.add_layer(params)
    if not params or type(params.name) ~= "string" or params.name == "" then
      error("Layer name is required")
    end
    local sprite = app.activeSprite or app.sprite
    if not sprite then
      error("No active sprite — open or create one")
    end
    if util.layerNameTaken(sprite.layers, params.name) then
      error("Layer already exists: " .. params.name)
    end
    local parent = nil
    if params.parent ~= nil then
      parent = util.findLayerByName(sprite.layers, tostring(params.parent))
      if not parent then
        error("Parent group not found: " .. tostring(params.parent))
      end
      if not parent.isGroup then
        error("Parent is not a group layer: " .. parent.name)
      end
    end
    local layer
    app.transaction("MCP: add_layer", function()
      if params.group then
        layer = sprite:newGroup()
      else
        layer = sprite:newLayer()
      end
      layer.name = params.name
      if params.role == "guide" then
        util.markLayer(layer, "guide")
      end
      if parent then
        layer.parent = parent
      end
      app.layer = layer
    end)
    util.refresh()
    return {
      name = layer.name,
      isGroup = layer.isGroup,
      layers = util.serializeLayers(sprite.layers),
    }
  end

  function handlers.delete_layer(params)
    if not params or type(params.name) ~= "string" or params.name == "" then
      error("Layer name is required")
    end
    local sprite = app.activeSprite or app.sprite
    if not sprite then
      error("No active sprite — open or create one")
    end
    local layer = util.findLayerByName(sprite.layers, params.name)
    if not layer then
      error("Layer not found: " .. params.name)
    end
    if layer.parent == sprite and #sprite.layers <= 1 then
      error("Cannot delete the last remaining top-level layer")
    end
    app.transaction("MCP: delete_layer", function()
      sprite:deleteLayer(layer)
    end)
    util.refresh()
    return {
      deleted = params.name,
      activeLayer = app.layer and app.layer.name or nil,
      layers = util.serializeLayers(sprite.layers),
    }
  end

  function handlers.set_active_layer(params)
    if not params or type(params.name) ~= "string" or params.name == "" then
      error("Layer name is required")
    end
    local sprite = app.activeSprite or app.sprite
    if not sprite then
      error("No active sprite — open or create one")
    end
    local layer = util.findLayerByName(sprite.layers, params.name)
    if not layer then
      error("Layer not found: " .. params.name)
    end
    app.layer = layer
    util.refresh()
    return {
      activeLayer = layer.name,
      isGroup = layer.isGroup,
    }
  end

  function handlers.set_layer_props(params)
    if not params or type(params.name) ~= "string" or params.name == "" then
      error("Layer name is required")
    end
    local sprite = app.activeSprite or app.sprite
    if not sprite then
      error("No active sprite — open or create one")
    end
    local layer = util.findLayerByName(sprite.layers, params.name)
    if not layer then
      error("Layer not found: " .. params.name)
    end

    if params.newName ~= nil and params.newName ~= layer.name and util.layerNameTaken(sprite.layers, params.newName) then
      error("Layer already exists: " .. tostring(params.newName))
    end

    app.transaction("MCP: set_layer_props", function()
      if params.newName ~= nil then
        layer.name = tostring(params.newName)
      end
      if params.role == "guide" then
        util.markLayer(layer, "guide")
      end
      if params.visible ~= nil then
        layer.isVisible = (params.visible == true)
      end
      if params.opacity ~= nil then
        local op = math.floor(params.opacity)
        if op < 0 then op = 0 elseif op > 255 then op = 255 end
        layer.opacity = op
      end
      if params.blendMode ~= nil then
        if layer.isGroup then
          error("Group layers do not support blendMode")
        end
        layer.blendMode = util.parseBlendMode(params.blendMode)
      end
    end)
    util.refresh()
    return {
      name = layer.name,
      visible = layer.isVisible,
      opacity = layer.opacity,
      isGroup = layer.isGroup,
    }
  end

  function handlers.add_frame(params)
    local sprite = app.activeSprite or app.sprite
    if not sprite then
      error("No active sprite — open or create one")
    end
    local afterIdx
    if params and params.after ~= nil then
      afterIdx = math.floor(params.after)
      if afterIdx < 1 or afterIdx > #sprite.frames then
        error("after frame out of range: " .. tostring(afterIdx))
      end
    else
      afterIdx = (app.frame and app.frame.frameNumber) or #sprite.frames
    end
    local shouldCopy = true
    if params and params.copy ~= nil then
      shouldCopy = (params.copy == true)
    end

    local newFrame
    app.transaction("MCP: add_frame", function()
      local srcDuration = sprite.frames[afterIdx].duration
      newFrame = sprite:newEmptyFrame(afterIdx + 1)
      newFrame.duration = srcDuration
      if shouldCopy then
        util.copyLayerCelsToFrame(sprite, sprite.layers, afterIdx, newFrame)
      end
      app.frame = newFrame
    end)
    util.refresh()
    return {
      frameNumber = newFrame.frameNumber,
      framesCount = #sprite.frames,
      copied = shouldCopy,
    }
  end

  function handlers.delete_frame(params)
    if not params or type(params.frame) ~= "number" then
      error("frame (1-based integer) is required")
    end
    local sprite = app.activeSprite or app.sprite
    if not sprite then
      error("No active sprite — open or create one")
    end
    if #sprite.frames <= 1 then
      error("Cannot delete the last remaining frame")
    end
    local deletedNum = math.floor(params.frame)
    local f = util.resolveFrame(sprite, params.frame)
    app.transaction("MCP: delete_frame", function()
      sprite:deleteFrame(f)
    end)
    if not app.frame or app.frame.frameNumber < 1 or app.frame.frameNumber > #sprite.frames then
      app.frame = sprite.frames[math.min(deletedNum, #sprite.frames)]
    end
    util.refresh()
    return {
      deletedFrame = deletedNum,
      framesCount = #sprite.frames,
      activeFrame = app.frame and app.frame.frameNumber or 1,
    }
  end

  function handlers.set_active_frame(params)
    if not params or type(params.frame) ~= "number" then
      error("frame (1-based integer) is required")
    end
    local sprite = app.activeSprite or app.sprite
    if not sprite then
      error("No active sprite — open or create one")
    end
    local f = util.resolveFrame(sprite, params.frame)
    app.frame = f
    util.refresh()
    return {
      activeFrame = f.frameNumber,
      framesCount = #sprite.frames,
    }
  end

  function handlers.set_frame_duration(params)
    if not params or type(params.frame) ~= "number" or type(params.ms) ~= "number" then
      error("frame and ms are required")
    end
    local sprite = app.activeSprite or app.sprite
    if not sprite then
      error("No active sprite — open or create one")
    end
    local f = util.resolveFrame(sprite, params.frame)
    local ms = math.max(1, math.floor(params.ms))
    app.transaction("MCP: set_frame_duration", function()
      f.duration = ms / 1000.0
    end)
    util.refresh()
    return {
      frame = f.frameNumber,
      durationMs = math.floor(f.duration * 1000 + 0.5),
    }
  end

  function handlers.get_palette(_params)
    local sprite = app.activeSprite or app.sprite
    if not sprite then
      error("No active sprite — open or create one")
    end
    local pal = sprite.palettes[1]
    local colors = {}
    if pal then
      for i = 0, #pal - 1 do
        table.insert(colors, util.colorToHex(pal:getColor(i)))
      end
    end
    return {
      size = #colors,
      colors = colors,
    }
  end

  function handlers.set_palette(params)
    if not params or not util.isTableLike(params.colors) then
      error("colors array is required")
    end
    local count = #params.colors
    if count < 1 or count > 256 then
      error("Palette must have between 1 and 256 colors")
    end
    local sprite = app.activeSprite or app.sprite
    if not sprite then
      error("No active sprite — open or create one")
    end
    local pal = Palette(count)
    for i, hex in ipairs(params.colors) do
      local c = util.parseColor(hex)
      pal:setColor(i - 1, Color { r = c.r, g = c.g, b = c.b, a = c.a })
    end
    app.transaction("MCP: set_palette", function()
      sprite:setPalette(pal)
    end)
    util.refresh()
    return {
      size = #sprite.palettes[1],
    }
  end

  function handlers.get_pixels(params)
    if not params or type(params.x) ~= "number" or type(params.y) ~= "number"
       or type(params.width) ~= "number" or type(params.height) ~= "number" then
      error("x, y, width, and height are required")
    end
    local x0 = math.floor(params.x)
    local y0 = math.floor(params.y)
    local w = math.floor(params.width)
    local h = math.floor(params.height)
    if w < 1 or h < 1 or w > 256 or h > 256 then
      error("width and height must be between 1 and 256")
    end

    local sprite = app.activeSprite or app.sprite
    if not sprite then
      error("No active sprite — open or create one")
    end

    local frame = util.resolveFrame(sprite, params.frame)
    if not frame then
      error("No active frame")
    end

    local img
    local useFlattened = true
    if params.layer ~= nil and params.flattened ~= true then
      useFlattened = false
    end

    if useFlattened then
      img = Image(sprite.spec)
      img:drawSprite(sprite, frame)
    else
      local layer = util.findLayerByName(sprite.layers, tostring(params.layer))
      if not layer then
        error("Layer not found: " .. tostring(params.layer))
      end
      if layer.isGroup then
        error("Target layer is a group layer: " .. layer.name)
      end
      if layer.isTilemap then
        error("tilemap layers not supported")
      end
      img = util.canvasCopy(sprite, layer, frame)
    end

    local sw = sprite.width
    local sh = sprite.height
    local rows = {}
    for dy = 0, h - 1 do
      local py = y0 + dy
      local row = {}
      for dx = 0, w - 1 do
        local px = x0 + dx
        if px >= 0 and px < sw and py >= 0 and py < sh then
          table.insert(row, util.pixelToHex(sprite, img:getPixel(px, py)))
        else
          table.insert(row, "#00000000")
        end
      end
      table.insert(rows, row)
    end

    return {
      x = x0,
      y = y0,
      width = w,
      height = h,
      frame = frame.frameNumber,
      flattened = useFlattened,
      rows = rows,
    }
  end

  function handlers.run_lua(params)
    if not params or type(params.code) ~= "string" or params.code == "" then
      error("code string is required")
    end
    if util.isLuaAllowed and not util.isLuaAllowed() then
      error("run_lua is disabled. Enable 'Allow run_lua' in the MCP Bridge dialog (and ASEPRITE_MCP_ALLOW_LUA=1 on the server).")
    end
    if type(util.luaKey) ~= "string" or util.luaKey == "" or params.luaKey ~= util.luaKey then
      error("run_lua rejected. Start the MCP server with ASEPRITE_MCP_ALLOW_LUA=1 so it can present its lua key.")
    end
    local env = setmetatable({}, { __index = _G })
    local chunk, loadErr = load(params.code, "mcp", "t", env)
    if not chunk then
      error("Lua syntax error: " .. tostring(loadErr))
    end
    local res
    app.transaction("MCP: run_lua", function()
      res = chunk()
    end)
    util.refresh()
    return {
      result = res ~= nil and tostring(res) or nil,
    }
  end

  function handlers.get_sprite_data(_params)
    local sprite = app.activeSprite or app.sprite
    if not sprite then
      error("No active sprite — open or create one")
    end
    return { data = sprite.data or "" }
  end

  function handlers.set_sprite_data(params)
    local sprite = app.activeSprite or app.sprite
    if not sprite then
      error("No active sprite — open or create one")
    end
    if not params or type(params.data) ~= "string" then
      error("data string is required")
    end
    app.transaction("MCP: set_sprite_data", function()
      sprite.data = params.data
    end)
    util.refresh()
    return { data = sprite.data or "" }
  end

  function handlers.add_reference_layer(params)
    local sprite = app.activeSprite or app.sprite
    if not sprite then
      error("No active sprite — open or create one")
    end
    if not params or type(params.path) ~= "string" or params.path == "" then
      error("path is required")
    end
    local name = (type(params.name) == "string" and params.name ~= "") and params.name or "reference"
    if util.layerNameTaken(sprite.layers, name) then
      error("Layer already exists: " .. name)
    end
    local opacity = 64
    if type(params.opacity) == "number" then
      opacity = math.max(1, math.min(255, math.floor(params.opacity)))
    end
    local src = Image { fromFile = util.normalizePath(params.path) }
    if not src then
      error("Could not read image: " .. params.path)
    end
    if src.width > sprite.width or src.height > sprite.height then
      local fit = math.min(sprite.width / src.width, sprite.height / src.height)
      src:resize {
        width = math.max(1, math.floor(src.width * fit + 0.5)),
        height = math.max(1, math.floor(src.height * fit + 0.5)),
        method = "bilinear",
      }
    end
    local layer
    local drawingLayer = app.layer
    app.transaction("MCP: add_reference_layer", function()
      layer = sprite:newLayer()
      layer.name = name
      layer.opacity = opacity
      layer.isEditable = false
      util.markLayer(layer, "reference")
      local img = Image(sprite.width, sprite.height, sprite.colorMode)
      img:drawImage(src, Point(0, 0))
      local frame = app.frame or sprite.frames[1]
      sprite:newCel(layer, frame, img, Point(0, 0))
    end)
    -- The reference is locked. Leaving it active would make the next draw call fail.
    if drawingLayer then
      app.layer = drawingLayer
    end
    util.refresh()
    return { name = layer.name, opacity = layer.opacity, editable = layer.isEditable, role = "reference" }
  end

  -- Small sprites come back too small to judge, so scale like render_preview does.
  local function writePreview(sprite, image, params)
    if not params or type(params.outPath) ~= "string" or params.outPath == "" then
      error("outPath is required")
    end
    local target = 1024
    local longest = math.max(image.width, image.height)
    local scale = longest > target and target / longest or math.floor(target / longest)
    if scale ~= 1 then
      image:resize {
        width = math.max(1, math.floor(image.width * scale + 0.5)),
        height = math.max(1, math.floor(image.height * scale + 0.5)),
        method = "nearest",
      }
    end
    local path = util.normalizePath(params.outPath)
    local ok = saveImage(sprite, image, path)
    if not ok and not app.fs.isFile(path) then
      error("Failed to write preview: " .. path)
    end
    return path, scale
  end

  function handlers.compare_reference(params)
    local sprite = app.activeSprite or app.sprite
    if not sprite then
      error("No active sprite — open or create one")
    end
    if not params or type(params.outPath) ~= "string" or params.outPath == "" then
      error("outPath is required")
    end
    local ref = nil
    util.eachLayer(sprite.layers, function(layer)
      if not ref and util.isReferenceLayer(layer) then
        ref = layer
      end
    end)
    if not ref then
      error("No reference layer. Add one with add_reference_layer.")
    end
    local index = (type(params.frame) == "number") and math.floor(params.frame) or ((app.frame and app.frame.frameNumber) or 1)
    if index < 1 or index > #sprite.frames then
      error("frame out of range: " .. tostring(index))
    end
    local art = Image(sprite.width, sprite.height, sprite.colorMode)
    local was = ref.isVisible
    ref.isVisible = false
    art:drawSprite(sprite, index)
    ref.isVisible = was
    local reference = Image(sprite.width, sprite.height, sprite.colorMode)
    local cel = ref:cel(index)
    if cel then
      reference:drawImage(cel.image, cel.position)
    end
    local gap = 1
    local out = Image(sprite.width * 2 + gap, sprite.height, sprite.colorMode)
    out:drawImage(art, Point(0, 0))
    out:drawImage(reference, Point(sprite.width + gap, 0))
    local path, scale = writePreview(sprite, out, params)
    return { path = path, width = out.width, height = out.height, scale = scale, frame = index }
  end

  function handlers.filmstrip(params)
    local sprite = app.activeSprite or app.sprite
    if not sprite then
      error("No active sprite — open or create one")
    end
    local limit = #sprite.frames
    if params and type(params.limit) == "number" then
      limit = math.max(1, math.min(16, math.floor(params.limit)))
    end
    limit = math.min(limit, #sprite.frames, 16)
    local gap = 1
    local out = Image(sprite.width * limit + gap * math.max(0, limit - 1), sprite.height, sprite.colorMode)
    for i = 1, limit do
      local frame = Image(sprite.width, sprite.height, sprite.colorMode)
      frame:drawSprite(sprite, i)
      out:drawImage(frame, Point((i - 1) * (sprite.width + gap), 0))
    end
    local path, scale = writePreview(sprite, out, params)
    return { path = path, width = out.width, height = out.height, scale = scale, frames = limit }
  end

  local function tintFrame(sprite, index, tint)
    local frame = Image(sprite.width, sprite.height, sprite.colorMode)
    frame:drawSprite(sprite, index)
    local painted = Image(sprite.width, sprite.height, sprite.colorMode)
    local keep = tint.keep or 0.35
    for y = 0, sprite.height - 1 do
      for x = 0, sprite.width - 1 do
        local c = Color(frame:getPixel(x, y))
        if c.alpha > 0 then
          painted:drawPixel(x, y, Color {
            r = math.floor(c.red * keep + tint.red * (1 - keep)),
            g = math.floor(c.green * keep + tint.green * (1 - keep)),
            b = math.floor(c.blue * keep + tint.blue * (1 - keep)),
            a = 255,
          })
        end
      end
    end
    return painted
  end

  function handlers.onion_preview(params)
    local sprite = app.activeSprite or app.sprite
    if not sprite then
      error("No active sprite — open or create one")
    end
    local index = (params and type(params.frame) == "number") and math.floor(params.frame) or ((app.frame and app.frame.frameNumber) or 1)
    if index < 1 or index > #sprite.frames then
      error("frame out of range: " .. tostring(index))
    end
    local previous = (params and params.previous) or { red = 70, green = 110, blue = 180, keep = 0.35 }
    local nextTint = (params and params.next) or { red = 180, green = 110, blue = 60, keep = 0.35 }
    local out = Image(sprite.width, sprite.height, sprite.colorMode)
    if index > 1 then
      out:drawImage(tintFrame(sprite, index - 1, previous), Point(0, 0))
    end
    if index < #sprite.frames then
      out:drawImage(tintFrame(sprite, index + 1, nextTint), Point(0, 0))
    end
    local current = Image(sprite.width, sprite.height, sprite.colorMode)
    current:drawSprite(sprite, index)
    out:drawImage(current, Point(0, 0))
    local path, scale = writePreview(sprite, out, params)
    return { path = path, width = out.width, height = out.height, scale = scale, frame = index }
  end

  local info = debug.getinfo(1, "S")
  local source = info and info.source or ""
  if source:sub(1, 1) == "@" then
    source = source:sub(2)
  end
  if source ~= "" and app.fs and app.fs.filePath then
    local extend = dofile(app.fs.joinPath(app.fs.filePath(source), "commands.lua"))
    if type(extend) == "function" then
      extend(handlers, util)
    end
  end

  return handlers
end
