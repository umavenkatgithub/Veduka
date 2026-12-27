// Optional OpenRouter-powered event-planning endpoint. The API key stays server-side.
async function aiPlanner(req, env) {
  const deny = (message, status = 400) => Response.json({ error: message }, { status });
  if (req.method !== "POST" || req.headers.get("x-event") !== "1" ||
      req.headers.get("sec-fetch-site") === "cross-site") return deny("Access denied", 403);
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return deny("Access denied", 403);
  if (!env.OPENROUTER_API_KEY) return deny("AI planner is not configured yet. Add OPENROUTER_API_KEY to the server environment.", 503);
  let input;
  try {
    const raw = await req.text();
    if (raw.length > 18000) return deny("Message is too long.", 413);
    input = JSON.parse(raw);
  } catch { return deny("Invalid request.", 400); }
  const clean = (v, max) => typeof v === "string" ? v.trim().slice(0, max) : "";
  const message = clean(input.message, 3000);
  if (!message) return deny("Enter a message to continue.");
  const history = Array.isArray(input.history) ? input.history.slice(-8).map(m => ({
    role: m?.role === "assistant" ? "assistant" : "user",
    content: clean(m?.content, 1500)
  })).filter(m => m.content) : [];
  const context = input.context && typeof input.context === "object" ? {
    city: clean(input.context.city, 80),
    event: clean(input.context.event, 80),
    date: clean(input.context.date, 20),
    slot: clean(input.context.slot, 30),
    guests: Number.isSafeInteger(input.context.guests) ? Math.max(0, Math.min(input.context.guests, 100000)) : null,
    budgetINR: Number.isSafeInteger(input.context.budgetINR) ? Math.max(0, Math.min(input.context.budgetINR, 100000000)) : null,
    area: clean(input.context.area, 100)
  } : {};
  const system = `You are Veduka's event-planning assistant for families in India. Help plan weddings, pujas and family celebrations in a practical, culturally respectful way. Ask one focused question at a time when essential details are missing. Give budget breakdowns in INR and clearly label estimates as estimates. Do not invent real vendors, prices, availability, ratings, contact details, auspicious dates or booking confirmations. The current Veduka catalogue and quote engine are the source of truth for listings, prices and availability; tell the user to use the app's service search to verify them. You cannot create, modify, pay for or confirm bookings. Never request OTPs, passwords, payment credentials or private booking codes. Keep advice concise and actionable. Current event details (may be incomplete): ${JSON.stringify(context)}`;
  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + env.OPENROUTER_API_KEY,
        "Content-Type": "application/json",
        "HTTP-Referer": env.APP_URL || "http://127.0.0.1:8787",
        "X-Title": "Veduka AI Planner"
      },
      body: JSON.stringify({
        model: env.OPENROUTER_MODEL || "openai/gpt-4o-mini",
        messages: [{ role: "system", content: system }, ...history, { role: "user", content: message }],
        temperature: 0.4,
        max_tokens: 700
      }),
      signal: AbortSignal.timeout(25000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("Veduka AI provider error", response.status);
      return deny(response.status === 429 ? "The AI planner is busy. Please try again shortly." : "The AI provider could not complete this request.", 502);
    }
    const answer = data.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) return deny("The AI returned an empty response. Please try again.", 502);
    return Response.json({ answer: answer.trim() });
  } catch (error) {
    console.error("Veduka AI request failed", String(error?.name || "Error"));
    return deny(error?.name === "TimeoutError" ? "The AI planner took too long. Please try again." : "Could not reach the AI provider. Please try again.", 502);
  }
}
