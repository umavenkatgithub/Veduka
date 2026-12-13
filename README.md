# Veduka (formerly Event Manager India) · Version 9
Source export with a local demonstration server. Requires Node.js 24 and npm. No package installation is needed.

## Run locally
1. Open a terminal in the root of the Veduka repository.
2. Run npm start and open http://127.0.0.1:8787 in a browser.
3. Try /register?service=priest for priests, /register for other vendors and /staff for administration.
4. Use admin or partner11 with password test for the local demo only. Use fictional information. Stop with Ctrl+C. The demo database resets on restart.

## Check the project
Run npm run build followed by npm test. The test suite uses in-memory SQLite. Opening index.html alone cannot run the booking API.

## Hosting
The web folder holds client assets. The worker folder contains the server and pricing logic. Build with npm run build to produce dist/server/index.js. Use a Worker-compatible host with a D1 binding named DB. Apply drizzle migrations in numeric order to an empty database. For Sites, .openai/hosting.json already points to project appgprj_6b1d9c270fac8191a1df02e51eac44c9. Configure a secret SEED_VERIFIERS JSON map using the account list and PBKDF2 scheme in local.mjs with unique random passwords for each account. Never deploy local.mjs or use the demo password on a public server. Static GitHub Pages alone cannot run this backend.

This export omits private vendor rows, live bookings, accounts and production credentials. The leads table starts empty. The original app's sample listings remain fictional. The optional street lookup uses Photon and needs internet access.

## Version 7 changes (family-facing improvements)
- Sort results by nearest, lowest price or highest price (unavailable and unpriced offers always last).
- Budget bar with amount remaining or over budget, in the plan bar and the plan review.
- Share the plan on WhatsApp, copy a text summary, or print/save as PDF (no phone number included).
- Booking confirmation explains what happens next; plain-language status help; tap-to-call provider; copy reference and code.
- Search and selections survive a page reload (this tab only; GPS position is not stored).
- Past dates are rejected by the date picker and by the server; the default date is 60 days ahead. Tests use relative dates.
- Clear "Open on your date" badge, helpful empty-results actions, loading bar, skip link, focus outlines, reduced-motion support.
- New strings translated into Telugu and Hindi.

## Version 8 changes
- Renamed to Veduka (Telugu వేడుక, "celebration").
- Priests: one registration can list several ceremonies, each with its own dakshina per event and duration. Each ceremony is submitted as its own application and keeps its own withdraw code.
- New priest fields: years of experience and preferred contact (Call, WhatsApp, or both). Customers see experience on the card and get a WhatsApp link after a request when the priest accepts WhatsApp.

## Version 9 MCP server
See the [MCP setup guide](mcp/README.md) for Claude Desktop and HTTP configuration. Install the server dependencies separately with `npm ci` in the `mcp` folder. Leave admin credentials and write access unset for public listing searches.
