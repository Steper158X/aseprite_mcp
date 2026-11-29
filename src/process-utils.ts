import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { platform } from "node:os";

function killProcessTree(child: ChildProcess): void {
  if (child.pid && process.platform === "win32") {
    try {
      spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true,
      });
    } catch {
      // Fall through to a direct kill if taskkill cannot start.
    }
  }
  try {
    child.kill();
  } catch {
    // The process may already have exited.
  }
}

export interface SpawnResult {
  exitCode: number | null;
  stdout: string;
  stderr: string;
}

export function spawnCapture(
  command: string,
  args: string[],
  options?: { timeoutMs?: number },
): Promise<SpawnResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;

    const timeoutMs = options?.timeoutMs;
    const timer =
      timeoutMs !== undefined
        ? setTimeout(() => {
            timedOut = true;
            killProcessTree(child);
          }, timeoutMs)
        : null;

    child.stdout?.setEncoding("utf8");
    child.stderr?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr?.on("data", (chunk: string) => {
      stderr += chunk;
    });

    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      reject(err);
    });

    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (timedOut) {
        reject(
          new Error(
            `Command "${command}" timed out after ${timeoutMs}ms` +
              (stderr ? `: ${stderr.trim()}` : ""),
          ),
        );
        return;
      }
      resolve({ exitCode: code, stdout, stderr });
    });
  });
}

export function formatPortConflict(port: number, listenError: string, owner: string | null): string {
  const who = owner ? ` by ${owner}` : "";
  return (
    `Port 127.0.0.1:${port} is already in use${who}. ` +
    "Another MCP server (Cursor, pi, or `pi mcp list`) is the usual cause. " +
    "Stop that process, or set ASEPRITE_MCP_PORT to a free port and restart Aseprite. " +
    `Closing Aseprite does not free this port. (${listenError})`
  );
}

/** Best-effort listener description. Failure just omits the pid from the error. */
export function describePortOwner(port: number): string | null {
  try {
    if (process.platform === "win32") {
      const netstat = spawnSync("netstat", ["-ano", "-p", "tcp"], {
        encoding: "utf8",
        timeout: 2000,
        windowsHide: true,
      });
      const line = (netstat.stdout ?? "").split(/\r?\n/).find((row) => {
        return row.includes(`:${port}`) && /LISTENING/i.test(row);
      });
      const pid = line?.trim().split(/\s+/).pop();
      if (!pid || !/^\d+$/.test(pid) || pid === "0") return null;
      const tasks = spawnSync("tasklist", ["/FI", `PID eq ${pid}`, "/FO", "CSV", "/NH"], {
        encoding: "utf8",
        timeout: 2000,
        windowsHide: true,
      });
      const name = (tasks.stdout ?? "").split(",")[0]?.replace(/"/g, "").trim();
      return name ? `pid ${pid} (${name})` : `pid ${pid}`;
    }

    const ss = spawnSync("ss", ["-ltnp", `sport = :${port}`], { encoding: "utf8", timeout: 2000 });
    const text = `${ss.stdout ?? ""}\n${ss.stderr ?? ""}`;
    const pid = text.match(/pid=(\d+)/);
    const proc = text.match(/\("([^"]+)"/);
    if (pid) return `pid ${pid[1]}${proc ? ` (${proc[1]})` : ""}`;

    const lsof = spawnSync("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN"], {
      encoding: "utf8",
      timeout: 2000,
    });
    const lsofLine = (lsof.stdout ?? "")
      .split(/\r?\n/)
      .find((row) => row && !row.startsWith("COMMAND"));
    if (!lsofLine) return null;
    const parts = lsofLine.trim().split(/\s+/);
    const command = parts[0];
    const lsofPid = parts[1];
    if (command && lsofPid && /^\d+$/.test(lsofPid)) return `pid ${lsofPid} (${command})`;
  } catch {
    return null;
  }
  return null;
}

export function openUrlInBrowser(url: string): void {
  try {
    const os = platform();
    const child =
      os === "win32"
        ? spawn("cmd", ["/c", "start", "", url], {
            stdio: "ignore",
            detached: true,
            windowsHide: true,
          })
        : os === "darwin"
          ? spawn("open", [url], { stdio: "ignore", detached: true })
          : spawn("xdg-open", [url], { stdio: "ignore", detached: true });
    child.on("error", () => {});
    child.unref();
  } catch {}
}
