# `@fablock/mcp-bridge`

Zero-drift local STDIO thin bridge for **FabLock Cloud MCP** (`https://mcp.fablock.io/mcp`).

## Why a Thin Bridge?

Remote HTTP MCP servers cannot read files directly from your local machine. `@fablock/mcp-bridge` solves this with **zero closed-source code** and **zero semantic translation**:

- Forwards every JSON-RPC 2.0 request (`initialize`, `tools/list`, `tools/call`, `resources/list`, `resources/read`) verbatim to `https://mcp.fablock.io/mcp`.
- Intercepts only local file path arguments on `audit_kicad_board`, `audit_ipc2581_board`, and `audit_gerber_pack` (`pcb_path`, `board_path`, `sch_path`, `gerber_zip`, `bom_path`, `cpl_path`, `board_contract`, `waivers_path`), reads those bytes locally, encodes them as `*_b64` + `*_filename`, strips the local path fields, and relays the cloud response verbatim (preserving `_meta`, Markdown briefs, and `structuredContent`).
- Enforces 50 MiB per-file and 64 MiB cumulative payload checks before uploading.
- Zero runtime dependencies (Node.js >= 20 built-ins only).

## Usage in MCP Hosts (Claude Desktop / Cursor / Claude Code / Antigravity)

```json
{
  "mcpServers": {
    "fablock": {
      "command": "npx",
      "args": ["-y", "@fablock/mcp-bridge"],
      "env": {
        "FABLOCK_API_KEY": "flk_live_your_key_here"
      }
    }
  }
}
```
