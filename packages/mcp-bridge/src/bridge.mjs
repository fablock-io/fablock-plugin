/**
 * FabLock Zero-Drift STDIO MCP Thin Bridge (`@fablock/mcp-bridge`).
 *
 * Proprietary Zero-Engine Policy:
 * - Contains ZERO FabLock verification rules, parsers, or IC truth libraries.
 * - Performs ZERO semantic translation: forwards every JSON-RPC 2.0 request to the
 *   exact same remote Streamable HTTP endpoint (`POST https://mcp.fablock.io/mcp`).
 * - ONLY intercepts `tools/call` for `audit_kicad_board`, `audit_ipc2581_board`, and
 *   `audit_gerber_pack` to read local filesystem paths into the cloud endpoint's native
 *   `*_b64` + `*_filename` arguments, strips the local path keys, and relays the cloud
 *   JSON-RPC response (`_meta`, `content`, `structuredContent`) verbatim.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

export const DEFAULT_MCP_URL = "https://mcp.fablock.io/mcp";
export const MCP_PROTOCOL_VERSION = "2025-03-26";
export const MAX_SINGLE_FILE_BYTES = 50 * 1024 * 1024; // 50 MiB
export const MAX_TOTAL_PAYLOAD_BYTES = 64 * 1024 * 1024; // 64 MiB
export const DEFAULT_TIMEOUT_MS = 120_000;

export class BridgeLocalError extends Error {
  /** @param {string} message @param {number} [code] */
  constructor(message, code = -32602) {
    super(message);
    this.name = "BridgeLocalError";
    this.code = code;
  }
}

/**
 * Local file path mappings for each cloud audit tool.
 * Every mapping strips `pathKey` and writes `b64Key` (plus optional `filenameKey`).
 */
const BOARD_TOOL_FILE_MAPPINGS = [
  { pathKey: "pcb_path", b64Key: "board_b64", filenameKey: "board_filename" },
  { pathKey: "board_path", b64Key: "board_b64", filenameKey: "board_filename" },
  { pathKey: "sch_path", b64Key: "sch_b64" },
  { pathKey: "gerber_zip", b64Key: "gerber_zip_b64" },
  { pathKey: "bom_path", b64Key: "bom_csv_b64" },
  { pathKey: "cpl_path", b64Key: "cpl_csv_b64" },
  { pathKey: "board_contract", b64Key: "board_contract_yaml_b64" },
  { pathKey: "waivers_path", b64Key: "waivers_yaml_b64" },
];

const GERBER_TOOL_FILE_MAPPINGS = [
  { pathKey: "gerber_zip", b64Key: "gerber_zip_b64", filenameKey: "gerber_filename" },
  { pathKey: "bom_path", b64Key: "bom_csv_b64" },
  { pathKey: "cpl_path", b64Key: "cpl_csv_b64" },
  { pathKey: "waivers_path", b64Key: "waivers_yaml_b64" },
];

/**
 * Resolve a local path string cleanly (supporting `file://` URIs cross-platform, `~/` home, and relative paths).
 * @param {string} rawPath
 * @param {string} [cwd]
 */
function resolveLocalPath(rawPath, cwd = process.cwd()) {
  let clean = rawPath.trim();
  if (clean.startsWith("file://")) {
    try {
      clean = fileURLToPath(clean);
    } catch {
      throw new BridgeLocalError(`Invalid file:// URI: ${rawPath}`);
    }
  } else if (clean === "~" || clean.startsWith("~/") || clean.startsWith("~\\")) {
    clean = path.join(os.homedir(), clean.slice(2));
  }
  return path.isAbsolute(clean) ? clean : path.resolve(cwd, clean);
}

/**
 * Read a local file with strict existence, file-type, 50 MiB per-file, and 64 MiB cumulative guards.
 * @param {string} rawPath
 * @param {string} fieldName
 * @param {{ totalBytes: number }} budget
 * @param {{ cwd?: string; maxFileBytes?: number; maxTotalBytes?: number }} [limits]
 */
function readLocalFileBase64(rawPath, fieldName, budget, limits = {}) {
  const maxFile = limits.maxFileBytes ?? MAX_SINGLE_FILE_BYTES;
  const maxTotal = limits.maxTotalBytes ?? MAX_TOTAL_PAYLOAD_BYTES;
  const resolved = resolveLocalPath(rawPath, limits.cwd);

  let stat;
  try {
    stat = fs.statSync(resolved);
  } catch {
    throw new BridgeLocalError(`Local file not found for '${fieldName}': ${resolved}`);
  }
  if (!stat.isFile()) {
    throw new BridgeLocalError(`Path for '${fieldName}' is not a regular file: ${resolved}`);
  }
  if (stat.size > maxFile) {
    const mb = (stat.size / (1024 * 1024)).toFixed(2);
    const limMb = (maxFile / (1024 * 1024)).toFixed(0);
    throw new BridgeLocalError(
      `Local file for '${fieldName}' (${path.basename(resolved)}, ${mb} MiB) exceeds ${limMb} MiB per-file limit.`,
      -32013,
    );
  }
  if (budget.totalBytes + stat.size > maxTotal) {
    const totMb = ((budget.totalBytes + stat.size) / (1024 * 1024)).toFixed(2);
    const limMb = (maxTotal / (1024 * 1024)).toFixed(0);
    throw new BridgeLocalError(
      `Cumulative local attachment size (${totMb} MiB) exceeds ${limMb} MiB total payload limit.`,
      -32013,
    );
  }
  const buf = fs.readFileSync(resolved);
  budget.totalBytes += buf.byteLength;
  return {
    b64: buf.toString("base64"),
    filename: path.basename(resolved),
  };
}

/**
 * Transform a JSON-RPC request in-place (cloning) by converting local file path arguments
 * of audit_* tools into cloud-native `*_b64` + `*_filename` fields and removing original path keys.
 * All non-audit JSON-RPC methods and parameters pass through untouched.
 *
 * @param {any} message
 * @param {{ cwd?: string; maxFileBytes?: number; maxTotalBytes?: number }} [options]
 */
export function rewriteAuditToolPaths(message, options = {}) {
  if (!message || typeof message !== "object" || message.method !== "tools/call") {
    return message;
  }
  const params = message.params;
  if (!params || typeof params !== "object") return message;
  const toolName = params.name;
  let mappings = null;
  if (toolName === "audit_kicad_board" || toolName === "audit_ipc2581_board") {
    mappings = BOARD_TOOL_FILE_MAPPINGS;
  } else if (toolName === "audit_gerber_pack") {
    mappings = GERBER_TOOL_FILE_MAPPINGS;
  } else {
    return message;
  }

  const origArgs =
    params.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments)
      ? params.arguments
      : {};
  const nextArgs = { ...origArgs };
  const budget = { totalBytes: 0 };

  // Account for any already-supplied *_b64 fields in the cumulative 64 MiB budget
  const maxTotal = options.maxTotalBytes ?? MAX_TOTAL_PAYLOAD_BYTES;
  for (const [k, v] of Object.entries(nextArgs)) {
    if (k.endsWith("_b64") && typeof v === "string" && v.trim()) {
      budget.totalBytes += Math.floor((v.trim().length * 3) / 4);
      if (budget.totalBytes > maxTotal) {
        const totMb = (budget.totalBytes / (1024 * 1024)).toFixed(2);
        const limMb = (maxTotal / (1024 * 1024)).toFixed(0);
        throw new BridgeLocalError(
          `Cumulative payload size (${totMb} MiB) exceeds ${limMb} MiB total payload limit.`,
          -32013,
        );
      }
    }
  }

  for (const { pathKey, b64Key, filenameKey } of mappings) {
    const rawVal = nextArgs[pathKey];
    if (typeof rawVal === "string" && rawVal.trim()) {
      if (!nextArgs[b64Key]) {
        const { b64, filename } = readLocalFileBase64(rawVal, pathKey, budget, options);
        nextArgs[b64Key] = b64;
        if (filenameKey && !nextArgs[filenameKey]) {
          nextArgs[filenameKey] = filename;
        }
      }
      delete nextArgs[pathKey];
    } else if (pathKey in nextArgs) {
      delete nextArgs[pathKey];
    }
  }

  return {
    ...message,
    params: {
      ...params,
      arguments: nextArgs,
    },
  };
}

/**
 * Forward a single JSON-RPC request (or batch) to the remote FabLock Cloud `/mcp` endpoint
 * and return the parsed JSON-RPC response (or `null` for notifications / 202 Accepted).
 *
 * @param {any} message
 * @param {{
 *   mcpUrl?: string;
 *   apiKey?: string;
 *   authHeader?: "x-api-key" | "bearer";
 *   timeoutMs?: number;
 *   cwd?: string;
 *   maxFileBytes?: number;
 *   maxTotalBytes?: number;
 *   fetchImpl?: typeof fetch;
 * }} config
 */
export async function forwardJsonRpcMessage(message, config = {}) {
  const mcpUrl = (config.mcpUrl || process.env.FABLOCK_MCP_URL || DEFAULT_MCP_URL).trim();
  const apiKey = (config.apiKey ?? process.env.FABLOCK_API_KEY ?? "").trim();
  const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const fetchImpl = config.fetchImpl ?? globalThis.fetch;

  if (!message || typeof message !== "object") {
    return {
      jsonrpc: "2.0",
      id: null,
      error: { code: -32600, message: "Invalid Request: JSON-RPC payload must be an object or array." },
    };
  }

  // Handle JSON-RPC batch arrays per-item so one local file error does not drop sibling IDs
  if (Array.isArray(message)) {
    if (message.length === 0) {
      return {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32600, message: "Invalid Request: empty batch." },
      };
    }
    const results = [];
    for (const item of message) {
      const res = await forwardJsonRpcMessage(item, config);
      if (res !== null) results.push(res);
    }
    return results.length > 0 ? results : null;
  }

  const isNotification = message.id === undefined;
  const reqId = message.id ?? null;

  let outbound;
  try {
    outbound = rewriteAuditToolPaths(message, config);
  } catch (err) {
    if (isNotification) return null;
    const msg = err instanceof Error ? err.message : String(err);
    const code = err instanceof BridgeLocalError ? err.code : -32602;
    if (message?.method === "tools/call") {
      return {
        jsonrpc: "2.0",
        id: reqId,
        result: {
          content: [{ type: "text", text: `**FabLock Bridge Error**\n\n${msg}` }],
          structuredContent: { ok: false, error: msg },
          isError: true,
        },
      };
    }
    return {
      jsonrpc: "2.0",
      id: reqId,
      error: { code, message: msg },
    };
  }

  /** @type {Record<string, string>} */
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json",
    "MCP-Protocol-Version": MCP_PROTOCOL_VERSION,
  };
  if (apiKey) {
    if (config.authHeader === "bearer") {
      headers.Authorization = `Bearer ${apiKey}`;
    } else {
      headers["X-API-Key"] = apiKey;
    }
  }

  let resp;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      resp = await fetchImpl(mcpUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(outbound),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    if (isNotification) return null;
    const isAbort = err && typeof err === "object" && err.name === "AbortError";
    const msg = isAbort
      ? `FabLock Cloud MCP request timed out after ${Math.round(timeoutMs / 1000)}s (${mcpUrl}).`
      : `Failed to reach FabLock Cloud MCP (${mcpUrl}): ${err instanceof Error ? err.message : String(err)}`;
    return {
      jsonrpc: "2.0",
      id: reqId,
      error: { code: -32004, message: msg },
    };
  }

  if (resp.status === 202 || resp.status === 204) {
    return null;
  }

  const rawText = await resp.text();
  let parsed = null;
  if (rawText.trim()) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
  }

  // HTTP 401 / 413 / 429 / 5xx — preserve cloud verbatim error message (including fablock.io/account links!)
  if (!resp.ok) {
    if (isNotification) return null;
    const cloudMsg =
      (parsed && typeof parsed === "object" && parsed.error && typeof parsed.error.message === "string"
        ? parsed.error.message
        : null) ||
      (parsed && typeof parsed === "object" && typeof parsed.detail === "string"
        ? parsed.detail
        : null) ||
      `FabLock Cloud MCP returned HTTP ${resp.status}: ${rawText.slice(0, 300)}`;
    const rpcCode =
      (parsed && typeof parsed === "object" && parsed.error && typeof parsed.error.code === "number"
        ? parsed.error.code
        : null) ||
      (resp.status === 401
        ? -32001
        : resp.status === 413
          ? -32013
          : resp.status === 429
            ? -32029
            : -32000);

    // For tools/call 401/429, return as tool error content so hosts reliably render the verbatim account link!
    if (message?.method === "tools/call" && (resp.status === 401 || resp.status === 429 || resp.status === 413)) {
      return {
        jsonrpc: "2.0",
        id: reqId,
        result: {
          content: [{ type: "text", text: cloudMsg }],
          structuredContent: { ok: false, status: resp.status, error: cloudMsg },
          isError: true,
        },
      };
    }

    return {
      jsonrpc: "2.0",
      id: reqId,
      error: { code: rpcCode, message: cloudMsg },
    };
  }

  if (parsed !== null) {
    return parsed;
  }

  if (isNotification) return null;
  return {
    jsonrpc: "2.0",
    id: reqId,
    error: { code: -32700, message: `Invalid JSON response from FabLock Cloud MCP (HTTP ${resp.status}).` },
  };
}

/**
 * Run newline-delimited JSON-RPC 2.0 STDIO bridge loop.
 * @param {{
 *   mcpUrl?: string;
 *   apiKey?: string;
 *   authHeader?: "x-api-key" | "bearer";
 *   timeoutMs?: number;
 *   input?: NodeJS.ReadableStream;
 *   output?: NodeJS.WritableStream;
 * }} [config]
 */
export async function runStdioBridge(config = {}) {
  const input = config.input ?? process.stdin;
  const output = config.output ?? process.stdout;
  const rl = readline.createInterface({ input, crlfDelay: Infinity });

  for await (const line of rl) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      output.write(
        `${JSON.stringify({
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: "Parse error: invalid JSON-RPC input line" },
        })}\n`,
      );
      continue;
    }
    const response = await forwardJsonRpcMessage(parsed, config);
    if (response !== null) {
      output.write(`${JSON.stringify(response)}\n`);
    }
  }
}
