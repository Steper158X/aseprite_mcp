import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// The server writes its port and token into the installed Aseprite extension, and upgrades it.
// Tests must never do that to the extension of the person running them.
const profile = mkdtempSync(join(tmpdir(), "aseprite-mcp-profile-"));
process.env.APPDATA = profile;
process.env.HOME = profile;
