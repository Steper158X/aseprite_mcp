export const SERVER_VERSION = "0.2.2";

/** Sent to the model at connect time, before it has called anything. */
export const SERVER_INSTRUCTIONS = `Draw and animate pixel art in Aseprite.

Modes: "live" edits the sprite open in the Aseprite window, one undo step per call. "headless" edits a background file, so the user sees nothing until you save. Every result reports its mode. get_status explains the current mode, names any connection problem, and gives filesRoot, the folder that relative paths start from.

Tools are grouped. draw, layer, frame, sprite, cel, and palette take an "action", and the action description lists the arguments of each one ("?" marks optional).

Coordinates are 0-based from the top-left. Frames are 1-based. Colors are #RRGGBB or #RRGGBBAA. Layers are addressed by name or Group/Name.

Workflow:
1. sprite action=new (16 to 64 px for a character), then layer action=add for each part.
2. Block in shapes with draw action=rect, ellipse, line, or fill. Use draw action=pixel-art for detail: rows of characters plus a palette map paint a whole sprite in one call.
3. Look at the result with get_screenshot after each pass, and fix what looks wrong. undo steps back one drawing call (particles, templates, and timing presets take several).
4. Animate with frame action=add (copies the current frame) and frame action=duration, then check with filmstrip.
5. sprite action=save writes .aseprite, .png, or .gif by file extension. sprite action=export writes a spritesheet.`;
