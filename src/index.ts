import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { LiveBackend, pruneOldSessions, Router } from "./backend.ts";
import {
  bridgeConfigPath,
  loadOrCreateBridgeConfig,
  previewUrl,
  resolveListenPort,
  startupMessage,
} from "./bridge-config.ts";
import { Bridge } from "./bridge.ts";
import { HeadlessBackend } from "./headless.ts";
import { SERVER_INSTRUCTIONS, SERVER_VERSION } from "./instructions.ts";
import { upgradeInstalledPlugin } from "./plugin-install.ts";
import { PreviewHub } from "./preview.ts";
import { openUrlInBrowser } from "./process-utils.ts";
import { registerDrawTools } from "./tools/draw.ts";
import { registerFrameTools } from "./tools/frames.ts";
import { registerInspectTools } from "./tools/inspect.ts";
import { registerLayerTools } from "./tools/layers.ts";
import { registerLuaTools } from "./tools/lua.ts";
import { registerPaletteTools } from "./tools/palette.ts";
import { registerPixelArtTools } from "./tools/pixel-art.ts";
import { registerSceneTools } from "./tools/scene.ts";
import { registerRuleDocs } from "./tools/rules.ts";
import { registerSpriteTools } from "./tools/sprite.ts";
import { registerCelTools } from "./tools/cels.ts";
import { registerBriefTools } from "./tools/brief.ts";
import { registerCraftTools } from "./tools/craft.ts";
import { registerMakeTools } from "./tools/make.ts";
import { registerMotionTools } from "./tools/motion.ts";
import { registerCritiqueTools } from "./tools/critique.ts";
import { hideAliases, registerNounTools } from "./tools/group.ts";
import { registerStatusTools } from "./tools/status.ts";

export async function startMcpServer(): Promise<void> {
  // Runs before the bridge config is written, because an upgrade replaces the extension folder.
  try {
    const upgraded = upgradeInstalledPlugin();
    if (upgraded) {
      console.error(
        `[aseprite-mcp] Upgraded the Aseprite extension from ${upgraded.from} to ${upgraded.to}. Restart Aseprite to load it.`,
      );
    }
  } catch (err) {
    console.error(`[aseprite-mcp] Could not upgrade the Aseprite extension: ${err instanceof Error ? err.message : String(err)}`);
  }
  const port = resolveListenPort();
  const secrets = loadOrCreateBridgeConfig({ port });
  const bridge = new Bridge();
  const preview = new PreviewHub();
  await bridge.start(port, { preview, token: secrets.token });

  pruneOldSessions();
  const live = new LiveBackend(bridge);
  const headless = new HeadlessBackend();
  const router = new Router({
    bridge,
    live,
    headless,
  });

  let lastOwnRenderTs = 0;
  let renderInFlight = false;
  let renderQueued = false;

  router.setFrameListener((frame) => {
    lastOwnRenderTs = Date.now();
    preview.publishFrame(frame);
  });

  preview.publishStatus(await router.getStatus());

  bridge.onConnectionChange(() => {
    void router.getStatus().then((status) => preview.publishStatus(status));
  });

  const triggerManualRender = async () => {
    if (renderInFlight) {
      renderQueued = true;
      return;
    }
    renderInFlight = true;
    try {
      do {
        renderQueued = false;
        if (router.getModeSetting() === "headless" || !live.isAvailable()) {
          break;
        }
        try {
          const rendered = await live.render();
          if (rendered) {
            lastOwnRenderTs = Date.now();
            preview.publishFrame({
              ...rendered,
              mode: "live",
              tool: "manual_edit",
              ts: Date.now(),
            });
          }
        } catch {
          // Ignore if no sprite is open or Aseprite disconnected mid-render
        }
      } while (renderQueued);
    } finally {
      renderInFlight = false;
    }
  };

  bridge.onEvent((event) => {
    if (event !== "sprite_changed") return;
    if (router.getModeSetting() === "headless" || !live.isAvailable()) return;
    if (Date.now() - lastOwnRenderTs <= 300) return;
    void triggerManualRender();
  });

  const mcp = new McpServer({ name: "aseprite-mcp", version: SERVER_VERSION }, { instructions: SERVER_INSTRUCTIONS });

  registerStatusTools(mcp, router);
  registerSpriteTools(mcp, router);
  registerDrawTools(mcp, router);
  registerLayerTools(mcp, router);
  registerFrameTools(mcp, router);
  registerPaletteTools(mcp, router);
  registerPixelArtTools(mcp, router);
  registerSceneTools(mcp, router);
  registerCritiqueTools(mcp, router);
  registerBriefTools(mcp, router);
  registerCraftTools(mcp, router);
  registerMotionTools(mcp, router);
  registerMakeTools(mcp, router);
  registerRuleDocs(mcp);
  registerInspectTools(mcp, router);
  registerCelTools(mcp, router);
  if (process.env.ASEPRITE_MCP_ALLOW_LUA === "1") {
    registerLuaTools(mcp, router);
  }
  registerNounTools(mcp);
  if (process.env.ASEPRITE_MCP_LIST_OLD_NAMES !== "1") hideAliases(mcp);

  const transport = new StdioServerTransport();
  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    try {
      await mcp.close();
    } catch {
      // ignore close errors
    }
    headless.dispose();
    bridge.stop();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
  transport.onclose = () => {
    void shutdown();
  };
  // The SDK transport ignores end-of-input. Without this the server outlives its
  // client, keeps the port, and locks the next session out of Aseprite.
  process.stdin.once("end", () => void shutdown());
  process.stdin.once("close", () => void shutdown());

  await mcp.connect(transport);
  console.error(startupMessage(bridge.port, bridgeConfigPath()));

  if (process.env.ASEPRITE_MCP_OPEN_PREVIEW === "1" && !bridge.portConflict) {
    openUrlInBrowser(previewUrl(bridge.port, bridge.token));
  }
}

async function main(): Promise<void> {
  await startMcpServer();
}

const isDirectRun =
  typeof process.argv[1] === "string" &&
  (process.argv[1].endsWith("index.ts") ||
    process.argv[1].endsWith("index.js") ||
    process.argv[1].replace(/\\/g, "/").endsWith("/index.ts") ||
    process.argv[1].replace(/\\/g, "/").endsWith("/index.js"));

if (isDirectRun) {
  main().catch((err) => {
    console.error("[aseprite-mcp] Fatal error:", err);
    process.exit(1);
  });
}
