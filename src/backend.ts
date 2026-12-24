import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { authorizeLuaCall, previewUrl } from "./bridge-config.ts";
import type { Bridge } from "./bridge.ts";
import { readFileBytes } from "./fs-utils.ts";
import { SERVER_VERSION } from "./instructions.ts";
import { getFsRoot, getReconnectTimeoutMs, notConnectedMessage } from "./protocol.ts";

export type BackendKind = "live" | "headless";
export type BackendMode = "auto" | "live" | "headless";

export interface RenderedPreview {
  png: Uint8Array;
  width: number;
  height: number;
  spriteWidth?: number;
  spriteHeight?: number;
  scale?: number;
  frame?: number;
  cropX?: number;
  cropY?: number;
  cropWidth?: number;
  cropHeight?: number;
  tile?: number;
}

export type RenderRequest = {
  frame?: number;
  scale?: number;
  maxSize?: number;
  grid?: boolean;
  layer?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  tile?: number;
};

export interface PreviewFrameEvent extends RenderedPreview {
  mode: BackendKind;
  tool: string;
  ts: number;
}

export interface Backend {
  readonly kind: BackendKind;
  isAvailable(): boolean;
  /** Why isAvailable() is false, in words a user can act on. */
  unavailableReason?(): string;
  call<T = unknown>(
    method: string,
    params?: Record<string, unknown>,
    opts?: { mutating?: boolean },
  ): Promise<T>;
  render(opts?: RenderRequest): Promise<RenderedPreview | null>;
}

const SESSION_PREFIX = "session-";
const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** One folder per server process, so two clients never edit the same headless document. */
export function getWorkdir(): string {
  return (
    process.env.ASEPRITE_MCP_WORKDIR?.trim() || join(tmpdir(), "aseprite-mcp", `${SESSION_PREFIX}${process.pid}-${startedAt}`)
  );
}

const startedAt = Date.now();

/** Drop session folders nobody has touched for a week. Unsaved work survives a restart until then. */
export function pruneOldSessions(base = join(tmpdir(), "aseprite-mcp"), now = Date.now()): void {
  if (!existsSync(base)) return;
  for (const name of readdirSync(base)) {
    if (!name.startsWith(SESSION_PREFIX)) continue;
    const dir = join(base, name);
    try {
      if (now - statSync(dir).mtimeMs > SESSION_MAX_AGE_MS) rmSync(dir, { recursive: true, force: true });
    } catch {
      // Another process may be pruning the same folder.
    }
  }
}

export function getConfiguredMode(envValue = process.env.ASEPRITE_MODE): BackendMode {
  const normalized = envValue?.trim().toLowerCase();
  if (normalized === "live" || normalized === "headless" || normalized === "auto") {
    return normalized;
  }
  return "auto";
}

export class LiveBackend implements Backend {
  readonly kind = "live" as const;
  private seq = 1;
  private readonly bridge: Bridge;
  private readonly workdir: string;

  constructor(bridge: Bridge, workdir = getWorkdir()) {
    this.bridge = bridge;
    this.workdir = workdir;
  }

  isAvailable(): boolean {
    return this.bridge.isConnected && !this.bridge.portConflict;
  }

  call<T = unknown>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const gated = authorizeLuaCall(method, params);
    return this.bridge.call<T>(method, gated.params);
  }

  async render(opts?: RenderRequest): Promise<RenderedPreview | null> {
    mkdirSync(this.workdir, { recursive: true });
    const outPath = join(this.workdir, `live-preview-${Date.now()}-${this.seq++}.png`);

    try {
      const params: Record<string, unknown> = { path: outPath };
      if (opts?.frame !== undefined) params.frame = opts.frame;
      if (opts?.scale !== undefined) params.scale = opts.scale;
      if (opts?.maxSize !== undefined) params.maxSize = opts.maxSize;
      if (opts?.grid) params.grid = true;
      if (opts?.layer !== undefined) params.layer = opts.layer;
      if (opts?.x !== undefined) params.x = opts.x;
      if (opts?.y !== undefined) params.y = opts.y;
      if (opts?.width !== undefined) params.width = opts.width;
      if (opts?.height !== undefined) params.height = opts.height;
      if (opts?.tile !== undefined) params.tile = opts.tile;

      const meta = await this.bridge.call<{
        width: number;
        height: number;
        spriteWidth?: number;
        spriteHeight?: number;
        scale?: number;
        frame?: number;
        cropX?: number;
        cropY?: number;
        cropWidth?: number;
        cropHeight?: number;
        tile?: number;
      }>("render_preview", params);

      const png = await readFileBytes(outPath);
      return {
        png,
        width: meta.width,
        height: meta.height,
        spriteWidth: meta.spriteWidth,
        spriteHeight: meta.spriteHeight,
        scale: meta.scale,
        frame: meta.frame,
        cropX: meta.cropX,
        cropY: meta.cropY,
        cropWidth: meta.cropWidth,
        cropHeight: meta.cropHeight,
        tile: meta.tile,
      };
    } finally {
      rmSync(outPath, { force: true });
    }
  }
}

export const NO_ASEPRITE_PATH =
  "ASEPRITE_PATH is not set. Set it to the full path of the Aseprite program in the MCP config.";

export interface RouterOptions {
  mode?: BackendMode;
  bridge: Bridge;
  live: LiveBackend;
  headless?: Backend | null;
  onFrame?: (frame: PreviewFrameEvent) => void;
}

export class Router {
  private readonly modeOverride?: BackendMode;
  private readonly bridge: Bridge;
  private readonly live: LiveBackend;
  private readonly headless: Backend | null;
  private onFrame?: (frame: PreviewFrameEvent) => void;

  constructor(options: RouterOptions) {
    this.modeOverride = options.mode;
    this.bridge = options.bridge;
    this.live = options.live;
    this.headless = options.headless ?? null;
    this.onFrame = options.onFrame;
  }

  setFrameListener(listener: (frame: PreviewFrameEvent) => void): void {
    this.onFrame = listener;
  }

  getModeSetting(): BackendMode {
    return this.modeOverride ?? getConfiguredMode();
  }

  /** After the GUI has connected once, wait briefly for it to return before failing the call. */
  private async waitForLiveIfNeeded(): Promise<void> {
    const mode = this.getModeSetting();
    const holdLive = mode === "live" || (mode === "auto" && this.bridge.everConnected);
    if (!holdLive || this.bridge.portConflict || this.live.isAvailable()) return;
    try {
      await this.bridge.waitForConnection(getReconnectTimeoutMs());
    } catch {
      // resolveBackend surfaces the not-connected error.
    }
  }

  resolveBackend(): Backend {
    const mode = this.getModeSetting();
    const conflict = this.bridge.portConflict;

    if (mode === "live") {
      if (conflict) throw new Error(conflict);
      if (this.live.isAvailable()) return this.live;
      throw new Error(notConnectedMessage(this.bridge.port));
    }

    if (mode === "headless") {
      if (this.headless?.isAvailable()) return this.headless;
      throw new Error(`ASEPRITE_MODE=headless is set, but ${this.headlessProblem()}`);
    }

    // A taken port means this process cannot reach the GUI. Use headless and say so.
    // A GUI that connected and then blinked is different: do not switch documents.
    if (conflict) {
      if (this.headless?.isAvailable()) return this.headless;
      throw new Error(conflict);
    }
    if (this.live.isAvailable()) return this.live;
    if (this.bridge.everConnected) {
      throw new Error(notConnectedMessage(this.bridge.port));
    }
    if (this.headless?.isAvailable()) return this.headless;

    throw new Error(
      `${notConnectedMessage(this.bridge.port)} Drawing without the window is not possible either: ${this.headlessProblem()}`,
    );
  }

  private headlessProblem(): string {
    return this.headless?.unavailableReason?.() ?? NO_ASEPRITE_PATH;
  }

  /** Aseprite keeps the extension it loaded at startup, even after a newer one is installed. */
  private extensionNote(): string | null {
    const installed = this.bridge.info?.plugin;
    if (!installed || installed === "unknown" || installed === SERVER_VERSION) return null;
    return `Aseprite is running extension ${installed} but this server is ${SERVER_VERSION}, so some tools fail. Restart Aseprite to load the matching extension. If this message stays, run "npx -y @steper158x/aseprite_mcp install-plugin" and restart Aseprite again.`;
  }

  async call<T = unknown>(
    method: string,
    params: Record<string, unknown> = {},
    opts?: { mutating?: boolean; toolName?: string },
  ): Promise<{ mode: BackendKind; result: T; note: string | null }> {
    await this.bridge.ensureListening();
    await this.waitForLiveIfNeeded();
    const backend = this.resolveBackend();
    let result: T;
    try {
      result = await backend.call<T>(method, params, opts);
    } catch (err) {
      const note = backend.kind === "live" ? this.extensionNote() : null;
      if (!note) throw err;
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(message.startsWith("Unknown method") ? note : `${message}\n${note}`);
    }

    if (opts?.mutating && this.onFrame) {
      try {
        const rendered = await backend.render();
        if (rendered) {
          this.onFrame({
            ...rendered,
            mode: backend.kind,
            tool: opts.toolName ?? method,
            ts: Date.now(),
          });
        }
      } catch {
        // Ignore preview render failures (e.g. if no active sprite remains)
      }
    }

    return { mode: backend.kind, result, note: this.sessionNote() };
  }

  async render(opts?: RenderRequest): Promise<{ mode: BackendKind } & RenderedPreview> {
    await this.bridge.ensureListening();
    await this.waitForLiveIfNeeded();
    const backend = this.resolveBackend();
    const rendered = await backend.render(opts);
    if (!rendered) {
      throw new Error("No active sprite — open or create one");
    }
    return { mode: backend.kind, ...rendered };
  }

  async getStatus() {
    await this.bridge.ensureListening();
    const bridgeStatus = this.bridge.getStatus();
    const modeSetting = this.getModeSetting();
    const headlessAvailable = Boolean(this.headless?.isAvailable());

    let activeBackend: BackendKind | null = null;
    try {
      activeBackend = this.resolveBackend().kind;
    } catch {
      activeBackend = null;
    }

    return {
      modeSetting,
      activeBackend,
      connected: bridgeStatus.connected,
      port: bridgeStatus.port,
      previewUrl: previewUrl(bridgeStatus.port, this.bridge.token),
      wsUrl: bridgeStatus.url,
      hello: bridgeStatus.hello,
      headlessAvailable,
      portConflict: bridgeStatus.portConflict,
      filesRoot: getFsRoot() ?? "any folder",
      note:
        [this.sessionNote(), this.extensionNote(), headlessAvailable ? null : `No headless mode: ${this.headlessProblem()}`]
          .filter(Boolean)
          .join(" ") || null,
    };
  }

  /** Same backend decision as get_status. No backend means no sprite, not a different one. */
  async ping(): Promise<{ mode: BackendKind | "none"; body: Record<string, unknown> }> {
    const status = await this.getStatus();
    if (!status.activeBackend) {
      return {
        mode: "none",
        body: {
          pong: false,
          hasActiveSprite: false,
          activeBackend: null,
          connected: status.connected,
          portConflict: status.portConflict,
          note: status.note,
        },
      };
    }
    const { mode, result, note } = await this.call("ping");
    const body: Record<string, unknown> =
      result && typeof result === "object" && !Array.isArray(result)
        ? { ...(result as Record<string, unknown>) }
        : { result };
    body.activeBackend = mode;
    body.connected = status.connected;
    body.portConflict = status.portConflict;
    body.note = note;
    return { mode, body };
  }

  private sessionNote(): string | null {
    const conflict = this.bridge.portConflict;
    if (!conflict) return null;
    if (this.getModeSetting() === "auto" && this.headless?.isAvailable()) {
      return `GUI port is taken, so auto mode is using headless. ${conflict}`;
    }
    return conflict;
  }
}
