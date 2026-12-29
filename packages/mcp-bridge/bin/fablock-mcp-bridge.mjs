#!/usr/bin/env node
/**
 * CLI entrypoint for `@fablock/mcp-bridge` (STDIO -> FabLock Cloud `/mcp`).
 *
 * Usage:
 *   FABLOCK_API_KEY="flk_live_..." fablock-mcp-bridge
 *   fablock-mcp-bridge --mcp-url https://mcp.fablock.io/mcp --api-key flk_live_...
 */

import { DEFAULT_MCP_URL, DEFAULT_TIMEOUT_MS, runStdioBridge } from "../src/bridge.mjs";

function parseArgs(argv) {
  let mcpUrl = process.env.FABLOCK_MCP_URL || DEFAULT_MCP_URL;
  let apiKey = process.env.FABLOCK_API_KEY || "";
  /** @type {"x-api-key" | "bearer"} */
  let authHeader = "x-api-key";
  let timeoutMs = Number.parseInt(process.env.FABLOCK_MCP_TIMEOUT_MS || "", 10) || DEFAULT_TIMEOUT_MS;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--mcp-url" && argv[i + 1]) {
      mcpUrl = argv[++i];
    } else if (arg === "--api-key" && argv[i + 1]) {
      apiKey = argv[++i];
    } else if (arg === "--bearer") {
      authHeader = "bearer";
    } else if (arg === "--timeout-ms" && argv[i + 1]) {
      const parsed = Number.parseInt(argv[++i], 10);
      if (Number.isFinite(parsed) && parsed > 0) timeoutMs = parsed;
    } else if (arg === "-h" || arg === "--help") {
      process.stderr.write(
        [
          "FabLock Cloud MCP STDIO Thin Bridge (@fablock/mcp-bridge)",
          "",
          "Usage:",
          "  FABLOCK_API_KEY=flk_live_... fablock-mcp-bridge [options]",
          "",
          "Options:",
          `  --mcp-url <url>       Cloud MCP endpoint (default: ${DEFAULT_MCP_URL})`,
          "  --api-key <key>       FabLock API key (or set FABLOCK_API_KEY)",
          "  --bearer              Send Authorization: Bearer instead of X-API-Key",
          `  --timeout-ms <ms>     Request timeout in ms (default: ${DEFAULT_TIMEOUT_MS})`,
          "  -h, --help            Show help",
          "",
        ].join("\n"),
      );
      process.exit(0);
    }
  }
  return { mcpUrl, apiKey, authHeader, timeoutMs };
}

const cfg = parseArgs(process.argv.slice(2));
runStdioBridge(cfg).catch((err) => {
  process.stderr.write(`fablock-mcp-bridge fatal error: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
