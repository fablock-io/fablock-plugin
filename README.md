# FabLock Agent Plugin & MCP Wrapper

Thin, open-source plugin manifests, workflow skill, and zero-drift STDIO bridge for **[FabLock](https://fablock.io)** — deterministic PCB and schematic pre-fabrication physical sign-off (`G1–G6`) for KiCad, IPC-2581, and Gerber + BOM/CPL.

> **RAM-only privacy**: Uploaded design files are parsed strictly in memory by FabLock Cloud and never stored. This repository contains only thin-client manifests, documentation, and workflow instructions — zero proprietary rules or server code.

- **Website**: https://fablock.io
- **Remote MCP Endpoint (Streamable HTTP)**: `https://mcp.fablock.io/mcp`
- **Official MCP Registry ID**: `io.fablock/fablock`
- **Free API Key (5 audits/month, full rules)**: https://fablock.io/account
- **Benchmarks (39 real & AI-generated boards)**: https://fablock.io/ecosystems
- **AI Discovery File**: https://fablock.io/llms.txt

## What FabLock Checks
- **G1–G6 deterministic physical gates** (`110` rules, `546` verified silicon models) returning exact `(x, y)` coordinates:
  - QFN/DFN thermal-pad stencil segmentation (prevents floating chips and voids during reflow)
  - DNP (do-not-populate) pads with stencil paste left enabled (prevents loose solder beads)
  - Open-drain, interrupt, reset, and I2C pull-up verification
  - Power traces or cutouts splitting inner ground reference planes (EMI / SI return paths)
  - High-speed differential skew, 2D thermal spreading, and 3D enclosure clearance

## Quick Setup

### 1. Remote Streamable HTTP (Recommended)
Set `FABLOCK_API_KEY` from [fablock.io/account](https://fablock.io/account), then configure your host:

```json
{
  "mcpServers": {
    "fablock": {
      "url": "https://mcp.fablock.io/mcp",
      "headers": {
        "X-API-Key": "${FABLOCK_API_KEY}"
      }
    }
  }
}
```

### 2. Local File Access (Zero-Drift STDIO Bridge)
When auditing local `.kicad_pcb`, `.kicad_sch`, IPC-2581, Gerber ZIP, BOM, or CPL files directly from disk, use the official npm package [`@fablock/mcp-bridge`](https://www.npmjs.com/package/@fablock/mcp-bridge):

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

Alternatively, download the standalone single-file script (zero npm required) from `https://fablock.io/mcp-bridge.mjs`.

### 3. Install Agent Skill (`skills.sh`)
```bash
npx skills add fablock-io/fablock-plugin
```

### 4. Host Manifests Included
- Official MCP Registry: `server.json` (`io.fablock/fablock`)
- Antigravity Plugin: `plugin.json` + `mcp_config.json`
- Claude Code Plugin & Marketplace: `.claude-plugin/plugin.json` + `.claude-plugin/marketplace.json`
- Cursor Plugin: `.cursor-plugin/plugin.json`
- Codex Plugin: `.codex-plugin/plugin.json` + `codex.mcp.json`
- Gemini Extension: `gemini-extension.json`
- Agent Skill: `skills/fablock-pcb-signoff/SKILL.md`
- OpenAI Apps / Plugins Reference: `openai-app/mcp.json`

## Cloud MCP Tools
| Tool | Purpose |
| :--- | :--- |
| `audit_kicad_board` | Full G1–G6 pre-fab audit on KiCad PCB + optional SCH/Gerber/BOM/CPL |
| `audit_ipc2581_board` | Full G1–G6 pre-fab audit on IPC-2581 |
| `audit_gerber_pack` | CAD-agnostic Gerber + Excellon (+ optional BOM/CPL) audit |
| `search_truth_chips` | Search verified IC pin and constraint models |
| `get_chip_truth` | Fetch pin contracts and key constraints for an IC MPN |
| `explain_rule` | Explain a rule ID, physical failure mode, and fix steps |
| `list_fab_profiles` | List fabrication capability profiles and stackups |
| `get_account_usage` | Check monthly audit quota and account tier |

## Glama Directory
Browse tools, check quality scores, and inspect the live connector listing on [Glama (`io.fablock/fablock`)](https://glama.ai/mcp/connectors/io.fablock/fablock):

[![FabLock MCP connector](https://glama.ai/mcp/connectors/io.fablock/fablock/badges/score.svg)](https://glama.ai/mcp/connectors/io.fablock/fablock)

## License
MIT License for the plugin manifests, workflow skill, and thin STDIO bridge in this repository. FabLock Cloud services remain proprietary (`https://fablock.io/terms`).
