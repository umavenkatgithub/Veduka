// Veduka MCP server. Lets an AI agent (Claude, ChatGPT/OpenAI Agents SDK, Codex...) work with a running Veduka.
// Public tools need no login. Admin tools need VEDUKA_USER / VEDUKA_PASSWORD. Writes need VEDUKA_ALLOW_WRITES=1.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const BASE = (process.env.VEDUKA_URL || "http://127.0.0.1:8787").replace(/\/$/, "");
const WRITES = process.env.VEDUKA_ALLOW_WRITES === "1";
let cookie = "";

async function call(op, data = {}, withCookie = false) {
  const r = await fetch(BASE + "/api", {
    method: "POST",
    headers: { "X-Event": "1", ...(withCookie && cookie ? { cookie } : {}) },
    body: JSON.stringify({ op, ...data }),
  });
  const v = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(v.error || "Request failed (" + r.status + ")");
  if (op === "login") cookie = (r.headers.get("set-cookie") || "").split(";")[0];
  return v;
}
async function admin(op, data = {}) {
  if (!cookie) {
    if (!process.env.VEDUKA_USER || !process.env.VEDUKA_PASSWORD)
      throw new Error("Admin tools need VEDUKA_USER and VEDUKA_PASSWORD in the server environment.");
    await call("login", { u: process.env.VEDUKA_USER, password: process.env.VEDUKA_PASSWORD });
  }
  try { return await call(op, data, true); }
  catch (e) {
    if (/sign|access|denied/i.test(e.message)) { cookie = ""; }
    throw e;
  }
}
const out = (v) => ({ content: [{ type: "text", text: typeof v === "string" ? v : JSON.stringify(v, null, 2).slice(0, 60000) }] });
const mask = (v) => JSON.stringify(v, (k, x) => /phone|^contact$|mobile|email|gst|photo/i.test(k) ? "[hidden]" : typeof x === "string" ? x.replace(/(?<![\d-])(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g, "[hidden]").replace(/[^\s@"]+@[^\s@"]+\.\w+/g, "[hidden]") : x, 2).slice(0, 60000);
const fail = (e) => ({ isError: true, content: [{ type: "text", text: String(e.message || e) }] });
const wrap = (fn) => async (a) => { try { return out(await fn(a)); } catch (e) { return fail(e); } };

function build() {
  const s = new McpServer({ name: "veduka", version: "1.0.0" });

  s.tool("veduka_config", "List Veduka cities, service categories (with ids) and event types for a city. Call this first to learn category ids.",
    { city: z.number().int().optional() }, wrap(async ({ city }) => {
      const c = await call("config", city ? { city } : {});
      return { cities: c.cities.map(({ id, name, state, status }) => ({ id, name, state, status })), city: { id: c.city.id, name: c.city.name, areas: c.city.areas.map((a) => a.name), events: c.city.settings.events }, categories: c.cats };
    }));

  s.tool("veduka_search", "Search listings for a city within 50 km. Returns up to 6 per page with a full quote (taxes included). Public data only; no contact numbers.",
    {
      city: z.number().int(), kind: z.number().int().describe("Category id from veduka_config"),
      date: z.string().regex(/^\d{4}-\d\d-\d\d$/).describe("Event date YYYY-MM-DD, today or later"),
      slot: z.enum(["Morning", "Evening", "Full day"]), guests: z.number().int().min(1), budget: z.number().int().min(1),
      event: z.string().describe("Event type, e.g. Wedding, Puja"), area: z.string().optional(),
      sort: z.enum(["near", "low", "high"]).optional(), page: z.number().int().min(0).optional(),
    }, wrap(async (a) => {
      const p = { date: a.date, slot: a.slot, guests: a.guests, budget: a.budget, event: a.event, area: a.area || "", chairs: a.guests, tables: Math.ceil(a.guests / 15), sort: a.sort || "near", choices: {}, ranges: {} };
      const r = await call("search", { city: a.city, p, ids: [], kind: a.kind, page: a.page || 0, compare: [] });
      return { more: r.more, rows: r.rows.map((l) => ({ id: l.id, name: l.name, area: l.area, kmAway: l.kmAway, total: l.quote.total, tier: l.quote.tier, problem: l.quote.error || null, details: l.details, ceremony: l.ceremony, experienceYears: l.experience, dakshina: l.ceremony ? l.rate : undefined })) };
    }));

  s.tool("veduka_track_booking", "Check the status of a family's request using its reference and private code (both supplied by the family).",
    { ref: z.string(), key: z.string() }, wrap(async ({ ref, key }) => {
      const r = await call("track", { ref, key });
      return { event: r.p, items: r.items.map((i) => ({ id: i.id, service: i.l.name, status: i.status, canCancel: i.cancel })) };
    }));

  s.tool("veduka_admin_dashboard", "ADMIN (read-only): listings awaiting approval, requests and counts for a city. Needs admin login configured on the server.",
    { city: z.number().int().optional(), page: z.number().int().min(0).optional() }, wrap(async ({ city, page }) => mask(await admin("dashboard", { ...(city ? { city } : {}), ...(page ? { page } : {}) }))));

  s.tool("veduka_admin_vendor_leads", "ADMIN (read-only): vendor and priest leads with stage and notes. Root admin only.",
    {}, wrap(async () => mask(await admin("vendorLeads"))));

  if (WRITES) {
    s.tool("veduka_admin_review_lead", "ADMIN (write): set a vendor lead's stage and note. Does not approve listings or create accounts.",
      { id: z.number().int(), stage: z.enum(["New", "Reviewing", "Follow up", "Declined", "Archived"]), note: z.string().max(500) },
      wrap(({ id, stage, note }) => admin("reviewLead", { id, stage, note })));
  }
  return s;
}

if (process.argv.includes("--http")) {
  const { createServer } = await import("node:http");
  const { StreamableHTTPServerTransport } = await import("@modelcontextprotocol/sdk/server/streamableHttp.js");
  const token = process.env.MCP_BEARER_TOKEN;
  if (!token) { console.error("Set MCP_BEARER_TOKEN before using --http."); process.exit(1); }
  createServer(async (req, res) => {
    if (req.url !== "/mcp") return res.writeHead(404).end();
    if (req.headers.authorization !== "Bearer " + token) return res.writeHead(401).end();
    const chunks = []; let size = 0, body;
    try {
      for await (const c of req) { if ((size += c.length) > 1e6) return res.writeHead(413).end(); chunks.push(c); }
      body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : undefined;
    } catch { return res.writeHead(400).end(); }
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on("close", () => transport.close());
    await build().connect(transport);
    await transport.handleRequest(req, res, body);
  }).listen(+process.env.PORT || 3333, () => console.error("Veduka MCP on :" + (process.env.PORT || 3333) + "/mcp"));
} else {
  await build().connect(new StdioServerTransport());
}
