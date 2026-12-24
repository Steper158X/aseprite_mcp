local reqPath = app.params.req
local resPath = app.params.res
local libDir = app.params.lib

local function writeJsonFile(path, tbl)
  local f, err = io.open(path, "w")
  if not f then
    error("Failed to open output file " .. tostring(path) .. ": " .. tostring(err))
  end
  f:write(json.encode(tbl))
  f:close()
end

if not reqPath or reqPath == "" or not resPath or resPath == "" or not libDir or libDir == "" then
  if resPath and resPath ~= "" then
    writeJsonFile(resPath, { ok = false, error = "Missing required script params: req, res, lib" })
  end
  return
end

local util = nil
local okMain, errMain = pcall(function()
  local rf, rerr = io.open(reqPath, "r")
  if not rf then
    error("Failed to open request file: " .. tostring(rerr))
  end
  local raw = rf:read("*a")
  rf:close()

  local req = json.decode(raw)
  util = dofile(app.fs.joinPath(libDir, "util.lua"))
  -- A crafted request file can set allowLua, but a raw localhost client cannot:
  -- only this batch script sees the flag, and the MCP server sets it only when
  -- ASEPRITE_MCP_ALLOW_LUA=1. The plugin path checks luaKey instead.
  util.isLuaAllowed = function()
    return req.allowLua == true
  end
  if req.allowLua == true then
    local key = req.luaKey
    if (type(key) ~= "string" or key == "") and util.isTableLike(req.params) then
      key = req.params.luaKey
    end
    util.luaKey = type(key) == "string" and key or ""
  else
    util.luaKey = ""
  end
  local buildHandlers = dofile(app.fs.joinPath(libDir, "handlers.lua"))
  local handlers = buildHandlers(util)

  local method = req.method
  if type(method) ~= "string" or type(handlers[method]) ~= "function" then
    error("Unknown method: " .. tostring(method))
  end

  if type(req.doc) == "string" and req.doc ~= "" and method ~= "new_sprite" and method ~= "open_sprite" then
    if app.fs.isFile(req.doc) then
      local sprite = app.open(req.doc)
      if sprite then
        app.activeSprite = sprite
        if util.isTableLike(req.state) then
          if type(req.state.layer) == "string" and req.state.layer ~= "" then
            local foundLayer = util.findLayerByName(sprite.layers, req.state.layer)
            if foundLayer then
              app.layer = foundLayer
            end
          end
          if type(req.state.frame) == "number" then
            local idx = math.floor(req.state.frame)
            if idx >= 1 and idx <= #sprite.frames then
              app.frame = sprite.frames[idx]
            end
          end
          -- A selection is not stored in the .aseprite file, so carry it between processes.
          local sel = req.state.selection
          if util.isTableLike(sel) then
            sprite.selection:select(Rectangle(sel.x, sel.y, sel.width, sel.height))
          end
          local function applySwatch(hex, assign)
            if type(hex) ~= "string" or hex == "" then
              return
            end
            pcall(function()
              local c = util.parseColor(hex)
              assign(Color { r = c.r, g = c.g, b = c.b, a = c.a })
            end)
          end
          applySwatch(req.state.fg, function(color) app.fgColor = color end)
          applySwatch(req.state.bg, function(color) app.bgColor = color end)
        end
      end
    end
  end

  local okCall, resultOrErr = pcall(handlers[method], req.params or {})
  if not okCall then
    writeJsonFile(resPath, {
      ok = false,
      error = util.errorText(resultOrErr),
    })
    return
  end

  local sprite = app.activeSprite or app.sprite
  if req.save and sprite and type(req.doc) == "string" and req.doc ~= "" then
    sprite:saveAs(req.doc)
  end

  local previewMeta = nil
  if req.render and sprite and type(req.previewPath) == "string" and req.previewPath ~= "" then
    previewMeta = handlers.render_preview({
      path = req.previewPath,
      frame = req.renderFrame,
      scale = req.renderScale,
      maxSize = req.renderMaxSize,
    })
  end

  local activeLayer = app.layer
  local activeFrame = app.frame
  local state = {
    hasSprite = (sprite ~= nil),
    frame = activeFrame and activeFrame.frameNumber or 1,
    selection = false,
  }
  if activeLayer then
    -- Two groups may hold layers with the same name, so remember the full path.
    state.layer = util.layerPath(activeLayer)
  end
  if sprite and not sprite.selection.isEmpty then
    local b = sprite.selection.bounds
    state.selection = { x = b.x, y = b.y, width = b.width, height = b.height }
  end
  if type(resultOrErr) == "table" then
    if type(resultOrErr.fg) == "string" then state.fg = resultOrErr.fg end
    if type(resultOrErr.bg) == "string" then state.bg = resultOrErr.bg end
  end
  if state.fg == nil and util.isTableLike(req.state) and type(req.state.fg) == "string" then
    state.fg = req.state.fg
  end
  if state.bg == nil and util.isTableLike(req.state) and type(req.state.bg) == "string" then
    state.bg = req.state.bg
  end

  local response = {
    ok = true,
    result = resultOrErr ~= nil and resultOrErr or {},
    state = state,
  }
  if previewMeta ~= nil then
    response.previewMeta = previewMeta
  end

  writeJsonFile(resPath, response)
end)

if not okMain then
  pcall(writeJsonFile, resPath, {
    ok = false,
    error = util and util.errorText(errMain) or tostring(errMain),
  })
end
