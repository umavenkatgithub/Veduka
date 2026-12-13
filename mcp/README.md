# Veduka MCP server

Lets an AI agent work with a running Veduka. Install once: `cd mcp && npm install`.

## Tools
| Tool | Needs login | What it does |
|---|---|---|
| `veduka_config` | no | Cities, category ids, event types |
| `veduka_search` | no | Quoted listings for a date, slot, guests, budget (sortable). No contact numbers |
| `veduka_track_booking` | family's ref + code | Status of a request |
| `veduka_admin_dashboard` | admin | Pending approvals and requests (read-only) |
| `veduka_admin_vendor_leads` | root admin | Vendor and priest leads (read-only) |
| `veduka_admin_review_lead` | admin + `VEDUKA_ALLOW_WRITES=1` | Set a lead's stage and note |

Listing approval and account creation are intentionally **not** exposed: approving creates a vendor password, so a person should do that in `/staff`.

## Environment
- `VEDUKA_URL` default `http://127.0.0.1:8787` (use your deployed address)
- `VEDUKA_USER`, `VEDUKA_PASSWORD` admin tools only. Use a city-admin account, never share the root password with an agent unless needed
- `VEDUKA_ALLOW_WRITES=1` to enable the write tool

## Connect to Claude (local)
Add to your Claude Desktop MCP config:
```json
{ "mcpServers": { "veduka": { "command": "node", "args": ["/full/path/Veduka/mcp/server.mjs"],
  "env": { "VEDUKA_URL": "https://your-veduka-address" } } } }
```

## Connect to an OpenAI agent
- **Agents SDK (local):** run the same command as a stdio MCP server (`MCPServerStdio` with `node /full/path/mcp/server.mjs`).
- **ChatGPT custom connector / remote use:** needs a public HTTPS address. Run `MCP_BEARER_TOKEN=<long random> PORT=3333 node server.mjs --http`, put it behind HTTPS (for example a reverse proxy), and add `https://your-host/mcp` with the bearer token. Connector support depends on your ChatGPT plan; check OpenAI's current docs.

Tip: keep admin credentials off any server reachable from the internet unless the bearer token is set and secret.
