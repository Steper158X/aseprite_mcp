import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

/**
 * Drives the server through a real MCP client and a real Aseprite, and judges the exported files.
 * Set ASEPRITE_PATH to run it. Every other test replaces Aseprite with a double.
 */
const asepritePath = process.env.ASEPRITE_PATH ?? "";
const hasAseprite = asepritePath !== "" && existsSync(asepritePath) && statSync(asepritePath).isFile();

const RED = "#ff0000ff";
const GREEN = "#00ff00ff";
const BLUE = "#0000ffff";
const FULL = { x: 0, y: 0, width: 8, height: 8, filled: true };

interface Picture {
  width: number;
  height: number;
  pixel(x: number, y: number): string;
  count(color?: string): number;
}

/** Decodes the 8-bit PNGs Aseprite writes. Transparent pixels read as "". */
function readPng(file: string): Picture {
  const bytes = readFileSync(file);
  const data: Buffer[] = [];
  let [width, height, colorType] = [0, 0, 0];
  let palette = Buffer.alloc(0);
  let alpha = Buffer.alloc(0);
  for (let at = 8; at < bytes.length; ) {
    const length = bytes.readUInt32BE(at);
    const type = bytes.toString("latin1", at + 4, at + 8);
    const body = bytes.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") [width, height, colorType] = [body.readUInt32BE(0), body.readUInt32BE(4), body[9] ?? 0];
    if (type === "PLTE") palette = Buffer.from(body);
    if (type === "tRNS") alpha = Buffer.from(body);
    if (type === "IDAT") data.push(body);
    at += 12 + length;
  }
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType] ?? 4;
  const raw = inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? out[y * stride + x - channels]! : 0;
      const up = y > 0 ? out[(y - 1) * stride + x]! : 0;
      const corner = x >= channels && y > 0 ? out[(y - 1) * stride + x - channels]! : 0;
      const guess = left + up - corner;
      const [dl, du, dc] = [Math.abs(guess - left), Math.abs(guess - up), Math.abs(guess - corner)];
      const paeth = dl <= du && dl <= dc ? left : du <= dc ? up : corner;
      const predicted = [0, left, up, (left + up) >> 1, paeth][filter ?? 0] ?? 0;
      out[y * stride + x] = (raw[y * (stride + 1) + 1 + x]! + predicted) & 255;
    }
  }
  const pixel = (x: number, y: number): string => {
    const at = (y * width + x) * channels;
    const value = [...out.subarray(at, at + channels)];
    let rgba = value;
    if (colorType === 0) rgba = [value[0]!, value[0]!, value[0]!, 255];
    if (colorType === 2) rgba = [...value, 255];
    if (colorType === 3) rgba = [...palette.subarray(value[0]! * 3, value[0]! * 3 + 3), alpha[value[0]!] ?? 255];
    if (colorType === 4) rgba = [value[0]!, value[0]!, value[0]!, value[1]!];
    return rgba[3] === 0 ? "" : `#${rgba.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  };
  const count = (color?: string): number => {
    let total = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) if (color ? pixel(x, y) === color : pixel(x, y)) total++;
    }
    return total;
  };
  return { width, height, pixel, count };
}

interface Reply {
  isError: boolean;
  text: string;
}

interface Session {
  dir: string;
  call(name: string, args?: Record<string, unknown>): Promise<Reply>;
  /** Fails the test when the tool reports an error. */
  ok(name: string, args?: Record<string, unknown>): Promise<Reply>;
  saved(name: string, args?: Record<string, unknown>): Promise<Picture>;
  close(): Promise<void>;
}

const open: Session[] = [];

async function session(): Promise<Session> {
  const dir = mkdtempSync(join(tmpdir(), "aseprite-mcp-real-"));
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) if (typeof value === "string") env[key] = value;
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["run", join(import.meta.dir, "..", "src", "cli-main.ts")],
    cwd: dir,
    env: {
      ...env,
      APPDATA: join(dir, "appdata"),
      ASEPRITE_MODE: "headless",
      ASEPRITE_MCP_CONFIG_DIR: join(dir, "config"),
      ASEPRITE_MCP_FS_ROOT: dir,
      ASEPRITE_MCP_PORT: String(20000 + Math.floor(Math.random() * 20000)),
    },
    stderr: "ignore",
  });
  const client = new Client({ name: "aseprite-test", version: "0.0.0" });
  await client.connect(transport);
  const call = async (name: string, args: Record<string, unknown> = {}): Promise<Reply> => {
    const result = await client.callTool({ name, arguments: args });
    const content = result.content as Array<{ type: string; text?: string }>;
    return { isError: result.isError === true, text: content.map((part) => part.text ?? "").join("\n") };
  };
  const ok = async (name: string, args?: Record<string, unknown>): Promise<Reply> => {
    const reply = await call(name, args);
    if (reply.isError) throw new Error(`${name} failed: ${reply.text}`);
    return reply;
  };
  const created: Session = {
    dir,
    call,
    ok,
    saved: async (name, args) => {
      await ok("sprite", { action: "save", path: name, ...args });
      return readPng(join(dir, name));
    },
    close: async () => {
      await client.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
  open.push(created);
  return created;
}

afterEach(async () => {
  for (const each of open.splice(0)) await each.close();
});

describe.skipIf(!hasAseprite)("real Aseprite (set ASEPRITE_PATH)", () => {
  const real = (name: string, body: (s: Session) => Promise<void>) => test(name, async () => body(await session()), 60_000);

  real("draws on a new sprite and on a layer chosen by name", async (s) => {
    await s.ok("sprite", { action: "new", width: 8, height: 8 });
    await s.ok("draw", { action: "rect", x: 0, y: 0, width: 2, height: 2, color: RED, filled: true });
    await s.ok("layer", { action: "add", name: "hat" });
    await s.ok("draw", { action: "rect", x: 4, y: 4, width: 2, height: 2, color: GREEN, filled: true, layer: "hat" });
    const picture = await s.saved("a.png");
    expect([picture.count(RED), picture.count(GREEN), picture.pixel(4, 4)]).toEqual([4, 4, GREEN]);

    const missing = await s.call("draw", { action: "rect", ...FULL, color: RED, layer: "nope" });
    expect(missing.isError).toBe(true);
    expect(missing.text).not.toMatch(/\.lua:\d+/);
  });

  real("mask, scopeRect, and selection limit every kind of edit", async (s) => {
    const mask = [{ x: 1, y: 1 }, { x: 2, y: 2 }];
    await s.ok("sprite", { action: "new", width: 8, height: 8 });
    await s.ok("draw", { action: "rect", ...FULL, color: RED, mask });
    expect((await s.saved("mask.png")).count()).toBe(2);
    expect((await s.call("draw", { action: "rect", ...FULL, color: RED, mask: [] })).isError).toBe(true);
    expect((await s.saved("empty.png")).count()).toBe(2);

    await s.ok("draw", { action: "rect", ...FULL, color: RED });
    await s.ok("draw", { action: "clear", mask });
    expect((await s.saved("clear-mask.png")).count()).toBe(62);

    await s.ok("draw", { action: "rect", ...FULL, color: RED });
    const small = { x: 0, y: 0, width: 2, height: 2 };
    await s.ok("draw", { action: "clear", rect: small, scopeRect: { x: 0, y: 0, width: 4, height: 4 } });
    expect((await s.saved("clear-rect.png")).count()).toBe(60);

    await s.ok("set_selection", { x: 4, y: 4, width: 2, height: 2 });
    await s.ok("draw", { action: "rect", ...FULL, color: GREEN, selection: true });
    expect((await s.saved("selection.png")).count(GREEN)).toBe(4);
  });

  real("reference and guide layers stay out of exports, and drawing continues on the art layer", async (s) => {
    await s.ok("sprite", { action: "new", width: 8, height: 8 });
    await s.ok("draw", { action: "rect", ...FULL, color: BLUE });
    await s.saved("ref.png");
    await s.ok("sprite", { action: "new", width: 8, height: 8 });
    await s.ok("add_reference_layer", { path: "ref.png" });
    await s.ok("draw", { action: "pixels", pixels: [{ x: 3, y: 3, color: RED }] });
    expect((await s.saved("art.png")).count()).toBe(1);
    await s.ok("sprite", { action: "export", path: "sheet.png" });
    expect(readPng(join(s.dir, "sheet.png")).count()).toBe(1);
    await s.ok("compare_reference");

    await s.ok("create_tile_grid", { columns: 2, rows: 2, tile: 8 });
    await s.ok("export_tilesheet", { path: "tiles.png", tile: 8 });
    expect(readPng(join(s.dir, "tiles.png")).count()).toBe(0);
    expect((await s.call("export_tilesheet", { path: "../outside.png", tile: 8 })).text).toContain("outside the allowed folder");
  });

  real("linked cels share edits until they are unlinked", async (s) => {
    await s.ok("sprite", { action: "new", width: 8, height: 8 });
    await s.ok("draw", { action: "rect", x: 0, y: 0, width: 2, height: 2, color: RED, filled: true });
    await s.ok("frame", { action: "add", copy: false });
    await s.ok("cel", { action: "link", frame: 2, sourceFrame: 1 });
    await s.ok("draw", { action: "pixels", frame: 1, pixels: [{ x: 7, y: 7, color: GREEN }] });
    expect((await s.saved("linked.png", { frame: 2 })).pixel(7, 7)).toBe(GREEN);
    await s.ok("cel", { action: "unlink", frame: 2 });
    await s.ok("draw", { action: "pixels", frame: 1, pixels: [{ x: 6, y: 6, color: GREEN }] });
    expect((await s.saved("unlinked.png", { frame: 2 })).pixel(6, 6)).toBe("");
  });

  real("an indexed sprite exports its palette colors", async (s) => {
    await s.ok("sprite", { action: "new", width: 8, height: 8, colorMode: "indexed" });
    await s.ok("palette", { action: "set", colors: ["#000000", "#ff0000", "#00ff00"] });
    await s.ok("draw", { action: "rect", ...FULL, color: GREEN });
    expect((await s.saved("indexed.png")).count(GREEN)).toBe(64);
  });

  real("a write that did not happen is reported as an error", async (s) => {
    await s.ok("sprite", { action: "new", width: 8, height: 8 });
    mkdirSync(join(s.dir, "folder.png"));
    writeFileSync(join(s.dir, "notes.txt"), "keep");
    expect((await s.call("sprite", { action: "export", path: "folder.png" })).isError).toBe(true);
    expect((await s.call("sprite", { action: "save", path: "folder.png" })).isError).toBe(true);
    expect((await s.call("sprite", { action: "save", path: "notes.txt" })).isError).toBe(true);
    expect(readFileSync(join(s.dir, "notes.txt"), "utf8")).toBe("keep");
  });

  real("tags stay in range, and a duplicated layer keeps its look", async (s) => {
    await s.ok("sprite", { action: "new", width: 8, height: 8 });
    await s.ok("frame", { action: "add" });
    await s.ok("add_tag", { name: "walk", fromFrame: 1, toFrame: 2 });
    expect((await s.call("set_tag", { name: "walk", fromFrame: 1, toFrame: 99 })).isError).toBe(true);
    await s.ok("layer", { action: "add", name: "shade" });
    await s.ok("layer", { action: "props", name: "shade", opacity: 128, blendMode: "multiply" });
    await s.ok("duplicate_layer", { name: "shade", newName: "copy" });
    const info = JSON.parse((await s.ok("get_sprite_info")).text);
    expect(info.tags[0]).toMatchObject({ fromFrame: 1, toFrame: 2 });
    expect(info.layers.find((each: { name: string }) => each.name === "copy")).toMatchObject({ opacity: 128 });
  });
});
