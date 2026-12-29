---
name: fablock-pcb-signoff
description: >-
  Run deterministic pre-fabrication physical verification (G1-G6) on KiCad,
  IPC-2581, or Gerber + BOM/CPL designs via FabLock Cloud MCP. Use before
  releasing hardware to fabrication, after AI-assisted schematic or PCB edits,
  or when verifying IC pin contracts, QFN thermal-pad stencil segmentation,
  DNP paste hygiene, open-drain pull-ups, return-path splits, differential skew,
  2D thermal spreading, or 3D mechanical clearance.
---

# FabLock Pre-Fabrication PCB Sign-Off

Use **FabLock** (`https://mcp.fablock.io/mcp`) to run deterministic physical checks on PCB designs instead of guessing from screenshots or relying on basic geometric DRC alone.

All design files are processed strictly in memory (**RAM-only, zero source-file retention**). Users can create a free API key (`5` monthly audits included, standard 2–8 layer boards, full rules) at `https://fablock.io/account`.

## When to Invoke FabLock
- Before exporting or releasing Gerbers, IPC-2581, or SMT assembly files to a board house.
- After an AI agent generates or modifies a KiCad schematic (`.kicad_sch`) or layout (`.kicad_pcb`).
- When verifying:
  - Exposed thermal pad stencil segmentation on QFN/DFN packages (prevents chip floating and voids during reflow).
  - DNP (do-not-populate) pads with stencil paste accidentally left enabled (prevents loose solder beads).
  - Open-drain, interrupt, reset, or I2C pins missing pull-up resistors.
  - Power traces or cutouts splitting inner ground reference planes (EMI / SI return-path discontinuities).
  - High-speed differential pair skew, impedance, or copper-plane clearance.
  - 2D thermal spreading, current-carrying trace temperature rise, and 3D enclosure clearance.
- When confirming authoritative IC pin contracts before wiring or reviewing a schematic.

## Available Cloud MCP Tools
- `audit_kicad_board` — Full G1–G6 pre-fab sign-off on a KiCad PCB (plus optional schematic, Gerber ZIP, BOM, CPL, and contract files).
- `audit_ipc2581_board` — Full G1–G6 pre-fab sign-off on an IPC-2581 board file.
- `audit_gerber_pack` — CAD-agnostic audit on a Gerber + Excellon ZIP (plus optional BOM and CPL) with no EDA source required.
- `search_truth_chips` — Search verified IC pin and constraint models by MPN, family, or category.
- `get_chip_truth` — Fetch pin contracts and key electrical/layout constraints for a specific IC part number.
- `explain_rule` — Explain a deterministic rule ID, its physical failure mode, layer thresholds, and concrete fix steps.
- `list_fab_profiles` — List supported fabrication capability profiles and stackup contracts.
- `get_account_usage` — Check remaining monthly audit quota and account tier.

## Closed-Loop Fix Workflow
1. **Check IC Contracts First (Schematic / Placement Stage)**
   Call `search_truth_chips` and `get_chip_truth` for primary regulators, MCUs, gate drivers, and interface ICs to catch missing pull-ups, bootstrap caps, or pin-mode traps early.
2. **Run the Deterministic Gate Audit**
   - For KiCad projects: call `audit_kicad_board`.
   - For IPC-2581 exports: call `audit_ipc2581_board`.
   - For fabrication ZIPs without EDA source: call `audit_gerber_pack`.
   When invoking from a local MCP host that cannot send raw base64 directly, configure the zero-drift STDIO bridge (`https://fablock.io/mcp-bridge.mjs` or `packages/mcp-bridge`) so local paths are encoded automatically.
3. **Prioritize by Physical Consequence**
   Fix findings in strict order: **Blocker** -> **Error** -> **Warning**. Translate every rule ID into the real hardware failure mode (e.g., floating QFN, solder bead short, floating interrupt, split return plane) when summarizing to the user.
4. **Apply Exact `(x, y)` Fixes & Re-Audit**
   Use the exact board coordinates, net names, component references, and rule guidance from the report to fix the schematic or PCB, then re-run the same audit tool until **0 Blockers** and **0 Errors** remain (or explicitly explain any documented waiver).

## Error Handling & Privacy Notes
- If the server returns an authentication error (`X-API-Key` missing or invalid), direct the user to `https://fablock.io/account` to create a free key and configure `FABLOCK_API_KEY`.
- If a file exceeds the upload cap or is missing locally, report the exact filename and limit cleanly rather than fabricating audit results.
- Never claim a board passed FabLock without actually running the audit tool and observing the returned report.
