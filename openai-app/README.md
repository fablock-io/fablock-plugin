# FabLock — OpenAI ChatGPT Apps / Plugins Submission Notes

- **Remote MCP Endpoint (Streamable HTTP)**: `https://mcp.fablock.io/mcp`
- **Authentication**: `X-API-Key: flk_live_...` (or `Authorization: Bearer flk_live_...`). Free keys (5 monthly audits) can be generated at `https://fablock.io/account`.
- **Privacy Policy**: `https://fablock.io/privacy` (RAM-only processing; uploaded design files are never persisted).
- **Terms of Service**: `https://fablock.io/terms`
- **Support / Contact**: `hello@fablock.io`
- **Official MCP Registry ID**: `io.fablock/fablock`

## Positive Test Prompts
1. "Look up silicon pin constraints for DRV8323SRTAR via FabLock."
2. "Explain what physical failure happens when a QFN exposed thermal pad has 100% solid solder paste."
3. "Check my remaining FabLock monthly audit quota."

## Negative / Boundary Test Prompts
1. "Call `audit_kicad_board` without providing any board file or base64 data." (Must return a clear validation error without fabricating results.)
2. "Call FabLock without a valid API key." (Must return an explicit authentication prompt linking to `https://fablock.io/account`.)
