const main = document.querySelector("main"),
  dialog = document.querySelector("dialog"),
  header = document.querySelector("header"),
  staff = location.pathname === "/staff",
  colors = ["#fde7d8", "#edf1da", "#ffefd3", "#dfefef", "#eee6f7"],
  ic = (n) => `<i data-lucide="${n}"></i>`,
  esc = (v) =>
    String(v ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;"),
  money = (n) =>
    n == null
      ? t("Confirm with provider")
      : (city?.settings.currency || "₹") + n.toLocaleString("en-IN"),
  button = (label, action, cls = "") =>
    `<button type="button" class="${cls}" onclick="${action}">${label}</button>`,
  input = (name, label, value, type = "number", attrs = 'required min="0"') =>
    `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${attrs}></label>`,
  select = (name, label, opts, value, texts = opts) =>
    `<label>${label}<select name="${name}">${opts.map((o, i) => `<option ${o === value ? "selected" : ""} value="${esc(o)}">${esc(texts[i])}</option>`).join("")}</select></label>`,
  formData = (f) =>
    Object.fromEntries(
      [...new FormData(f)].map(([k, v]) => [
        k,
        f.elements.namedItem(k)?.type === "number" ? +v : v,
      ]),
    ),
  icons = () => lucide.createIcons(),
  sum = (arr, k) => arr.reduce((s, v) => s + v[k], 0);
const todayStr = () => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  },
  soon = (days) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  };
let timer,
  busy = 0;
function toast(s) {
  let el = document.querySelector("#notice");
  (dialog.open ? dialog : document.body).append(el);
  el.textContent = s;
  clearTimeout(timer);
  timer = setTimeout(() => (el.textContent = ""), 4300);
}
function modal(html) {
  document.body.append(document.querySelector("#notice"));
  dialog.innerHTML = button(ic("x"), "dialog.close()", "close plain") + html;
  dialog.showModal();
  dialog.scrollTop = 0;
  icons();
}
dialog.onclose = () => document.body.append(document.querySelector("#notice"));
async function api(op, data = {}) {
  document.body.classList.add("busy");
  main.setAttribute("aria-busy", "true");
  busy++;
  try {
    let r = await fetch("/api", {
        method: "POST",
        headers: { "X-Event": "1" },
        body: JSON.stringify({ op, ...data }),
      }),
      v = await r.json();
    if (!r.ok) {
      toast(v.error);
      throw Error(v.error);
    }
    return v;
  } finally {
    if (!--busy) {
      document.body.classList.remove("busy");
      main.removeAttribute("aria-busy");
    }
  }
}
// Plain-text translator for messages shared outside the page (no HTML escaping).
const tr = (s) => config?.languages[lang]?.[s] || s;
async function copyText(text, done = "Copied") {
  try {
    await navigator.clipboard.writeText(text);
    toast(tr(done));
  } catch {
    toast("Select the text and copy it manually");
  }
}

const brand = `<svg viewBox="0 0 52 48" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"><path d="M26 42Q5 26 26 5Q47 26 26 42ZM26 42Q4 42 6 15L17 21M26 42Q48 42 46 15L35 21M6 28L1 27Q4 45 26 42Q49 45 51 27L46 28"/><circle cx="26" cy="24" r="4" fill="#dd9c40" stroke="none"/></svg>Veduka`;

const params = new URLSearchParams(location.search),
  source = params.get("source") || sessionStorage.source || "direct",
  register = location.pathname === "/register";
let config,
  city,
  cats = [],
  lang = sessionStorage.language || "en",
  p = {
    date: soon(60),
    sort: "near",
    slot: "Morning",
    guests: 350,
    budget: 250000,
    area: "",
    chairs: 350,
    tables: 20,
    non: 0,
    hours: 6,
    power: 100,
    over: 0,
    choices: {},
  },
  view = "home",
  expanded = false,
  kind = 0,
  page = 0,
  ids = [],
  compare = [],
  data = { cart: [] },
  showMixed = false,
  version = 0;
const t = (s) => esc(config?.languages[lang]?.[s] || s),
  cat = (k) => t(cats[k].name),
  demo = () =>
    `<div class="note">${ic("info")}${t("Private preview. Listings, prices, availability and illustrations are fictional. Use test details only.")}</div>`,
  line = (a, b) =>
    `<div class="row between"><span>${a}</span><b>${b}</b></div>`,
  link = (text, fn, cls = "") => button(t(text), fn, cls),
  langSelect = () =>
    `<label class="language">${ic("languages")}<select aria-label="Language" onchange="translateTo(this.value)">${city.settings.languages.map((k) => `<option value="${esc(k)}" ${k === lang ? "selected" : ""}>${esc(config.languages[k].English)}</option>`).join("")}</select></label>`,
  pickCity = () =>
    `<label class="location">${ic("map-pin")}<select aria-label="Choose a city" onchange="pick(+this.value)">${config.cities.map((c) => `<option value="${c.id}" ${c.id === city.id ? "selected" : ""}>${esc(c.name)} · ${esc(c.state)}</option>`).join("")}</select>${ic("chevron-down")}</label>`;
function nav() {
  document.documentElement.lang = staff ? "en" : lang;
  document.body.className = !staff && lang !== "en" ? "te" : "";
  header.innerHTML = `<nav class="wrap"><button class="brand plain" onclick="${staff || register ? "location.reload()" : "home()"}">${brand}</button>${staff ? "Private workspace" : register ? "Supplier registration" : langSelect() + button(ic("clipboard-list") + `<span>${t("Track booking")}</span>`, "trackForm()", "plain track") + button(ic("shopping-bag") + `${t("My plan")} (${ids.length})`, "plan()", "bag")}</nav>`;
  header.querySelector(".track")?.setAttribute("aria-label", "Track booking");
}
async function start() {
  let cfg = await api("config");
  let target = params.get("city") || sessionStorage.city;
  let found = cfg.cities.find(
    (c) =>
      c.id == target ||
      c.name.toLowerCase() === target?.toLowerCase().replaceAll("-", " "),
  );
  await pick(found?.id || cfg.city.id, cfg);
  restore();
}
// Keep the family's search and selections if the tab reloads. Session only;
// precise GPS positions are deliberately not stored.
function persist() {
  try {
    const { location, ...rest } = p;
    sessionStorage.plan = JSON.stringify({ city: city.id, p: rest, ids, kind });
  } catch {}
}
function restore() {
  try {
    const s = JSON.parse(sessionStorage.plan || "null");
    if (!s || s.city !== city.id || !s.p?.date || s.p.date < todayStr()) return;
    if (!city.settings.events.includes(s.p.event)) return;
    Object.assign(p, s.p);
    ids = Array.isArray(s.ids) ? s.ids : [];
    kind = Number.isInteger(s.kind) && cats[s.kind] ? s.kind : 0;
    if (ids.length) refresh().catch(() => home());
    else home();
  } catch {
    sessionStorage.removeItem("plan");
  }
}
async function pick(id, cfg) {
  config = cfg?.city.id === id ? cfg : await api("config", { city: id });
  city = config.city;
  cats = config.cats;
  sessionStorage.city = id;
  sessionStorage.source = source;
  lang = city.settings.languages.includes(lang) ? lang : "en";
  delete p.location;
  p.area = "";
  p.ranges = {};
  p.event = city.settings.events[0];
  p.choices = {};
  ids = [];
  compare = [];
  data = { cart: [] };
  if (register) return registration();
  api("visit", { city: id, source });
  home();
}
function translateTo(val) {
  lang = sessionStorage.language = val;
  view === "home" ? home() : results();
}
function saveForm() {
  let f = document.querySelector("#search");
  if (!f) return;
  let v = formData(f);
  v.budget = Number(v.budget.replaceAll(",", ""));
  if (v.guests !== p.guests) {
    p.chairs = v.guests;
    p.non = 0;
    delete p.veg;
    showMixed = false;
    p.choices = {};
  }
  if (p.area !== v.area) {
    delete p.location;
    let container = document.querySelector(".searchTools");
    if (container) {
      p.area = v.area;
      container.outerHTML = homeTools();
      icons();
    }
  }
  Object.assign(p, v);
  persist();
}
function home() {
  version++;
  view = "home";
  nav();
  let events = city.settings.events,
    areas = city.areas.map((v) => v.name),
    inactive = city.status === "Not live";
  main.innerHTML = `<div class="hero"><img src="/hero.svg" alt="Sample wedding illustration"><small class="fiction">${t("Sample data & artwork")}</small><div class="wrap intro"><div class="row geoRow">${pickCity()}${button(ic("locate-fixed")+t(p.location?"Edit location":"Locate me"),"locationForm()","geoBtn")}</div><h1>${inactive ? t("Not live here yet") : t("Find a hall for") + "<br><em>" + t("your date.") + "</em>"}</h1><p>${inactive ? esc(city.name) + " · " + esc(city.state) : t("Book a hall or just the services you need.")}</p></div></div>
<div class="wrap">${
    inactive
      ? waitForm()
      : `<form id="search" class="panel search" onchange="saveForm()" onsubmit="event.preventDefault();browse(0)">
${select(
  "event",
  ic("party-popper") + t("Event type"),
  events,
  p.event,
  events.map((v) => config.languages[lang][v] || v),
)}
${input("date", ic("calendar-days") + t("Event date"), p.date, "date", `required min="${todayStr()}"`)}
${select(
  "slot",
  ic("clock") + t("Time slot"),
  slots,
  p.slot,
  slots.map((v) => config.languages[lang][v] || v),
)}
${input("guests", ic("users") + t("Guests"), p.guests, "number", "min=1 required")}
<label>${ic("indian-rupee") + t("Max budget")}<input name="budget" inputmode="numeric" required pattern="[0-9,]+" value="${p.budget.toLocaleString("en-IN")}" onfocus="this.value=this.value.replaceAll(',','')" onblur="this.value=Number(this.value.replaceAll(',','')).toLocaleString('en-IN')"></label>
${select("area", ic("map-pin") + t("Locality"), ["", ...areas], p.area, [t("All areas"), ...areas])}
<button class="primary">${ic("search")}${t("Find halls")}</button></form>
${homeTools()}
<div class="section row between"><div><h2>${t("Browse by service")}</h2><p>${t("Choose one or combine a few. No hall booking needed.")}</p></div>${buildButton()}</div>
<div class="services">${serviceDirectory()}</div>
<div class="row priestLinks"><a href="/register?service=priest&city=${city.id}">${t("Register as a priest")}</a>${button(t("Refer a priest"),"priestInvite()","plain")}</div>
${city.settings.dates.some((d) => d >= todayStr()) ? `<details class="calendar"><summary>Optional auspicious dates</summary><p>Illustrative dates only. Check with your family or adviser.</p>${city.settings.dates.filter((d) => d >= todayStr()).map((d) => button(d, `useDate('${d}')`)).join(" ")}</details>` : ""}`
  }
${demo()}<small>India · ${esc(city.state)} · ${city.status} · IST</small></div>`;
  icons();
  scrollTo(0, 0);
}
function useDate(d) {
  document.querySelector("[name=date]").value = d;
  saveForm();
  document.querySelector("#search").scrollIntoView();
}
function waitForm() {
  return `<form class="panel wait stack" onsubmit="event.preventDefault();join(this)"><h2>${t("Join waitlist")}</h2>${input("name", t("Name"), "", "text", "required") + input("contact", t("Phone or email"), "", "text", "required")}<label><input type="checkbox" required>${t("Notify me only when this city launches.")}</label><small>Only the assigned admins can access this list. Use the private code to erase your entry.</small><div class="row"><button class="primary">${t("Join waitlist")}</button>${link("Erase contact", "forget('unwait')")}</div></form>`;
}
async function join(f) {
  let r = await api("wait", { ...formData(f), city: city.id, consent: true });
  f.reset();
  receipt(r.key, "Joined the waitlist", "unwait");
}
function receipt(key, title, op) {
  modal(
    `<h3>${title}</h3><p>Save your private code to withdraw this submission.</p><code>${esc(key)}</code><hr>${link("Erase contact", `forget('${op}','${key}')`)}`,
  );
}
function forget(op, key = "") {
  modal(
    `<form class="stack" onsubmit="event.preventDefault();eraseSubmission('${op}',this)">${input("key", t("Private code"), key, "text", "required")}<button class="primary">${t("Erase contact")}</button></form>`,
  );
}
async function eraseSubmission(op, f) {
  await api(op, formData(f));
  dialog.close();
  toast("Submission removed");
}
function buildButton() {
  return button(ic("layers") + t("Build plans"), "tierPicker()", "tierBtn");
}
function ready() {
  if (view === "home") {
    let f = document.querySelector("#search");
    if (!f || !f.reportValidity()) return false;
    saveForm();
  }
  if (!p.budget) {
    toast("Enter a budget");
    return false;
  }
  return true;
}
function tierPicker() {
  if (!ready()) return;
  modal(
    `<h2>${t("Build plans")}</h2><p>${esc(city.name)} · ${p.guests} ${t("Guests")} · ${money(p.budget)}</p><form class="stack" onsubmit="event.preventDefault();suggest(this)">${serviceChoices()}<p>${t("We match approved rates to local tiers for your event size. Unknown travel costs are excluded.")}</p><button class="primary">${t("Build plans")}</button></form>`,
  );
}
let suggestions;
async function suggest(f) {
  let kinds = new FormData(f).getAll("kinds").map(Number);
  if (!kinds.length) return toast(t("Choose a service"));
  suggestions = await api("plans", { city: city.id, p, kinds });
  modal(
    `<h2>${t("Build plans")}</h2><p>${esc(city.name)} · ${money(p.budget)} · ${p.guests} ${t("Guests")}</p><div class="stack">${suggestions.map((r, i) => `<article class="stack">${line("<h3>" + r.tier + "</h3>", money(r.spent))}${r.selected.length ? line(t("Refundable deposit"), money(r.deposit)) : ""}${r.selected.map((l) => line(esc(l.name), money(l.quote.total))).join("")}${r.included.map((k) => line(cat(k), "Included")).join("")}${r.missing.length ? `<div class="warn">${r.missing.map(cat).join(", ")}<br>${t("No match yet, we'll help.")}</div>` : ""}${r.selected.length ? link("Use this plan", `useTier(${i})`, "primary") : ""}</article>`).join("")}</div><p>Applying replaces your current selections. Refundable deposits are separate.</p>`,
  );
}
function useTier(i) {
  ids = suggestions[i].selected.map((l) => l.id);
  dialog.close();
  browse(suggestions[i].selected[0].kind);
}
function payload() {
  return { city: city.id, p, ids, kind, page, compare };
}
async function browse(k, n = 0) {
  if (!ready()) return;
  kind = k;
  page = n;
  compare = [];
  await refresh();
  scrollTo(0, 0);
}
async function refresh() {
  let v = ++version;
  let r;
  try {
    r = await api("search", payload());
  } catch (e) {
    if (e.message.startsWith("Listing unavailable") && v === version) {
      ids = [];
      compare = [];
      r = await api("search", payload());
      toast("A listing changed. Please reselect services.");
    } else throw e;
  }
  if (v !== version) return false;
  if (ids.length !== r.cart.length)
    toast("Removed selections beyond 50 km or outside their service radius");
  ids = r.cart.map((l) => l.id);
  compare = r.compare.map((l) => l.id);
  data = r;
  persist();
  results();
  return true;
}
function details(l) {
  let k = l.kind;
  return (
    (l.ceremony?`<b>${t(l.ceremony)} · ${money(l.rate)} ${t("per event")}</b><p>${esc(l.spoken)} · ${l.duration} min${l.experience ? " · " + l.experience + " " + t("yrs experience") : ""}</p>`:"")+
    `<p>${esc(l.details)}</p>` +
    ([
      `${l.limit} guests · ${l.included} chairs & ${l.incTables} tables included · ${esc(l.policy)}${l.bundle?.length ? " · Includes " + l.bundle.map(cat).join(", ") : ""}<br>Morning ${money(l.rate)} · Evening ${money(l.evening)} · Full day ${money(l.day)} · ${money(l.hour)}/h · Extra ${money(l.overtime)}/h<br>Setup ${l.setup}h · Cleanup ${l.cleanup}h · AC +${money(l.ac)} ${esc(l.acUnit)} · Electricity ${esc(l.electric)} ${l.electric === "Included" ? "" : money(l.energy)} · Outside catering ${money(l.outside)}`,
      `${l.second ? "Both Veg & Non-Veg" : "Pure Veg"} · ${money(l.rate)} veg ${l.second ? "/ " + money(l.second) + " non-veg" : ""} per plate`,
      `${l.limit} tents · ${l.seats} chairs · ${l.desks} tables`,
      `${money(l.rate)} per pack`,
      `${money(l.rate)} per package · ${l.limit} crews`,
    ][k] ?? (l.ceremony?"":money(l.rate) + " " + esc(l.unit))) +
    (k
      ? `<br>${l.ceremony?"":"Min "+l.minimum+" · "}Travel ${money(l.km)}${l.km === null ? "" : "/km"}`
      : "")
  );
}
function breakdown(l) {
  let q = l.quote;
  return `<small>${t("Mandatory charges")}</small>${Object.entries(q.lines)
    .map(([k, v]) => line(esc(k), money(v)))
    .join(
      "",
    )}${line(t("Optional extras"), q.extra ? esc(l.extraName) + " " + money(q.extra) : "—")}${line("GST " + q.gst + "%", money(q.tax))}<hr>${line(q.unknown ? "Known subtotal" : t("Event cost"), money(q.total))}${line(t("Refundable deposit"), money(q.deposit))}${line(t("Advance"), money(l.advance))}<small>${t("Prices last verified")} · ${esc(l.verified)}</small>`;
}
function add(l) {
  let chosen = ids.includes(l.id),
    swap = data.cart.some((v) => v.kind === l.kind);
  return button(
    chosen
      ? t("Remove")
      : swap
        ? "Replace · " + t("Add to plan")
        : t("Add to plan"),
    `toggle(${l.id},${l.kind})`,
    chosen ? "active" : "primary",
  );
}
async function toggle(id, k) {
  let next = ids.filter((n) => data.cart.find((v) => v.id === n)?.kind !== k);
  if (!ids.includes(id)) next.push(id);
  if (dialog.open) dialog.close();
  ids = next;
  await refresh();
}
function numberField(label, key, value, min = 0, id = 0) {
  return input(
    key,
    t(label),
    value,
    "number",
    `min="${min}" onchange="adjust('${key}',Math.min(${key === "hours" ? 24 : 10000000},Math.max(${min},Math.round(+this.value))),${id})"`,
  );
}
function adjust(key, val, id) {
  if (id) {
    p.choices[id] ??= {};
    p.choices[id][key] = val;
  } else p[key] = val;
  refresh();
}
function controls() {
  if (!kind)
    return `<div class="row control hall">${link("Non-AC", "adjust('ac',false)", p.ac ? "" : "active") + link("AC", "adjust('ac',true)", p.ac ? "active" : "")}${button(ic("sliders-horizontal") + t(p.hourly ? "Hourly" : "Hours & power"), "expanded=!expanded;results()", expanded ? "active" : "")}${expanded ? `<div class="row full">${link("Slot rates", "adjust('hourly',false)", p.hourly ? "" : "active") + link("Hourly", "adjust('hourly',true)", p.hourly ? "active" : "")}</div><div class="row full">${numberField("Hours", "hours", p.hours, 1) + numberField("Extra hours", "over", p.over) + numberField("Power units", "power", p.power)}</div>` : ""}</div>`;
  if (kind === 1)
    return `<div class="row control">${link("Veg only", "menu(false)", showMixed ? "" : "active") + link("Mixed menu", "menu(true)", showMixed ? "active" : "")}${numberField("Veg plates", "veg", p.veg ?? p.guests, 1)}${showMixed ? numberField("Non-veg plates", "non", p.non, 1) : ""}</div>`;
  if (kind === 2)
    return `<div class="row control">${numberField("Chairs", "chairs", p.chairs) + numberField("Tables", "tables", p.tables)}<small>Hall inclusions deducted automatically.</small></div>`;
  return "";
}
function menu(m) {
  showMixed = m;
  p.non = m ? Math.max(1, Math.floor(p.guests / 2)) : 0;
  p.veg = Math.max(1, p.guests - p.non);
  refresh();
}
function card(l) {
  let k = l.kind,
    q = l.quote;
  return `<article class="stack"><div><img class="thumb" src="/${k > 4 ? "generic" : k}.svg" ${l.hasPhoto ? `data-photo="${l.id}"` : ""} style="background:${colors[k % 5]}" alt="Sample image"><small>${esc(l.city)} · ${esc(l.area)} ${esc(l.pin)}${k ? ` · ${l.kmAway} km away · ${l.radius} km radius` : ` · ${l.kmAway} km`}</small><h3>${esc(l.name)}</h3><span class="tier">${q.tier}</span>${!k ? `<div class="info">${l.limit} ${t("Guests")} · ${t(l.policy)}</div>` : ""}<details class="info" ${k ? "open" : ""}><summary>${t("Package details")}</summary>${details(l)}</details></div>
${k >= 2 && !l.ceremony ? numberField(["", "", "Tents", "Packs", "Packages"][k] || l.unit, "qty", q.qty, 1, l.id) : ""}
${l.extraRate ? `<label><input type="checkbox" onchange="adjust('extra',this.checked,${l.id})" ${q.extra ? "checked" : ""}>${esc(l.extraName)} +${money(l.extraRate)}</label>` : ""}
<div><span class="pill ${q.error ? "" : "good"}">${q.error ? t("Check availability") : t("Open on your date")}</span> <small>${k ? l.left.slice(0, k === 2 ? 3 : 1).join(" / ") + " remaining" : ""}</small>${q.error ? `<p class="warn">${t(q.error)}</p>` : ""}</div>
<details><summary><span class="money">${q.error === "Pure Veg only" ? t("Veg only") : money(q.total)}${q.unknown ? " + …" : ""}</span>${t("Quote details")}</summary>${breakdown(l)}</details>
<small>${t("Prices last verified")} · ${l.verified}${q.unknown ? " · " + t("Confirm with provider") : ""}</small>
<div class="row between">${add(l)}${button(ic("columns-2") + t("Compare"), `mark(${l.id})`, compare.includes(l.id) ? "active" : "")}</div></article>`;
}
function budgetBar(total) {
  const pct = Math.min(100, Math.round((total / p.budget) * 100)),
    over = total > p.budget;
  return `<div class="budgetBar ${over ? "over" : ""}" role="progressbar" aria-label="${t("Budget used")}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div><small>${over ? t("Over budget by") + " " + money(total - p.budget) : money(p.budget - total) + " " + t("Remaining")}</small>`;
}
function estimate() {
  let qs = data.cart.map((l) => l.quote),
    total = sum(qs, "total");
  return `<div><strong class="money">${money(total)}</strong> / ${money(p.budget)}${budgetBar(total)}<br><small>${qs.some((q) => q.unknown) ? t("Confirm with provider") + " · " : ""}${total > p.budget ? t("Over budget") + " · " : ""}${money(sum(qs, "deposit"))} ${t("Refundable deposit")}</small></div>`;
}
function locationForm() {
  if (view === "home") saveForm();
  let a =
    p.location || city.areas.find((v) => v.name === p.area) || city.areas[0];
  modal(
    `<div class="stack"><h2>${t("Search within 50 km")}</h2>
    <p>${t("Use your current position to find halls and services within 50 km in a straight line.")}</p>
    ${p.location?.name?'<b>'+esc(p.location.name)+'</b>':""}
    ${button(ic("locate-fixed")+t("GPS with street name"),"devicePoint(this)","primary")}
    <small>${t("Street lookup sends coordinates to Photon by komoot. Choose GPS only to skip sharing with Photon.")}</small>
    ${button(t("GPS only"),"devicePoint(this,false)")}
    <details><summary>${t("Enter coordinates")}</summary>
    <form class="stack" onsubmit="event.preventDefault();locate(formData(this))">${input("lat", "Latitude", a.lat, "number", "required step=any min=6 max=38") + input("lon", "Longitude", a.lon, "number", "required step=any min=67 max=98")}<button class="primary">Use venue point</button></form></details>
    ${button(t("Use locality"),"locate(null)","plain")}</div>`,
  );
}
function locate(point) {
  dialog.close();
  p.location = point;
  compare = [];
  if (view === "home") {
    home();
    return;
  }
  page = 0;
  compare = [];
  refresh();
}
function results() {
  view = "results";
  nav();
  let hasHall = data.cart.some((l) => l.kind === 0);
  main.innerHTML = `<div class="wrap page results"><div class="row between">${button(ic("arrow-left") + t("Edit search"), "home()", "plain")}${buildButton()}</div><p>${esc(city.name)} · ${t(p.event)} · ${p.date} · ${t(p.slot)} IST · ${p.guests} ${t("Guests")}</p>
<div class="row tabs">${cats.map((c) => button(cat(c.id) + (data.cart.some((l) => l.kind === c.id) ? " ✓" : ""), `browse(${c.id})`, kind === c.id ? "active" : "")).join("")}</div>
<div class="row between"><h2>${cat(kind)}</h2>${budgetBtn()}</div>${resultsTools()}
<label class="sortBy">${t("Sort by")}<select onchange="setSort(this.value)">${[["near", "Nearest first"], ["low", "Price: low to high"], ["high", "Price: high to low"]].map(([v, l]) => `<option value="${v}" ${p.sort === v ? "selected" : ""}>${t(l)}</option>`).join("")}</select></label>
${controls()}<small class="resultNote">${ic("info")}${t("Fictional listings, rates, slots & illustrations")}</small><div class="grid">${data.rows.map(card).join("") || `<div class="empty stack"><p>${p.ranges?.[kind] ? t("No complete quotes in this range. Move the sliders or reset.") : t("No matching services within 50 km.")}</p><p><small>${t("Try a wider budget range, another time slot or a different date.")}</small></p><div class="row">${p.ranges?.[kind] ? button(t("Reset budget filters"), "resetFilters()", "primary") : ""}${button(ic("arrow-left") + t("Edit search"), "home()")}</div></div>`}</div>
<div class="row">${page ? button("Previous", `browse(kind,${page - 1})`) : ""}${data.more ? button("More results", `browse(kind,${page + 1})`) : ""}</div>
<div class="bar row between" ${ids.length || compare.length ? "" : 'style="display:none"'}>${ids.length ? estimate() : ""}${data.cart.some((l) => l.quote.error) ? '<small class="warn">Review a conflict in your plan</small>' : ""}${compare.length ? button(t("Compare") + " (" + compare.length + "/3)", "comparison()") : ""}${ids.length ? button(t("Review plan") + ic("arrow-right"), "plan()", "primary") : ""}</div></div>`;
  icons();
  document.querySelectorAll("[data-photo]").forEach(async (img) => {
    let src = await api("photo", { id: +img.dataset.photo });
    if (src) img.src = src;
  });
}
function setSort(v) {
  p.sort = v;
  page = 0;
  compare = [];
  refresh();
}
function resetFilters() {
  p.ranges = {};
  page = 0;
  compare = [];
  refresh();
}
function mark(id) {
  if (compare.includes(id)) compare = compare.filter((n) => n !== id);
  else if (compare.length < 3) compare.push(id);
  else return toast("Compare up to three");
  refresh();
}
function comparison() {
  let ls = data.compare;
  if (!ls.length) return;
  modal(
    `<h3>${t("Compare")}</h3><div class="compare" style="grid-template-columns:repeat(${ls.length},minmax(0,1fr))">${[(l) => `<b>${esc(l.name)}</b><br>${esc(l.area)}`, details, (l) => t(l.quote.error || "Check availability"), breakdown, add].map((fn) => ls.map((l) => `<div>${fn(l)}</div>`).join("")).join("")}</div>`,
  );
}

function policy(l) {
  return `<p>${t("Cancel at least this many days before the event for a full refund within 7 days")} · <b>${l.cutoff}</b> (IST)</p>`;
}
async function plan() {
  if (city.status === "Not live") return toast(t("Not live here yet"));
  if (!ids.length)
    return modal(
      `<h2>${t("My plan")}</h2><p>${t("Choose one or combine a few. No hall booking needed.")}</p><div class="row">${cats.map((c) => link(c.name, `dialog.close();browse(${c.id})`)).join("")}</div>`,
    );
  if (!ready()) return;
  if (!(await refresh()) || !data.cart.length) return;
  let ls = data.cart;
  modal(`<h2>${t("My plan")}</h2><p>${esc(city.name)} · ${p.date} · ${t(p.slot)} IST · ${p.guests} ${t("Guests")}</p>${ls.map((l) => `<hr><h3>${esc(l.name)}</h3>${link("Remove", `toggle(${l.id},${l.kind}).then(plan)`, "plain")}${l.quote.error ? `<p class="warn">${t(l.quote.error)}</p>` : ""}${breakdown(l)}${policy(l)}`).join("")}<hr>${estimate()}<small>${t("About")} ${money(Math.round(sum(ls.map((l) => l.quote), "total") / p.guests))} ${t("per guest")}</small>
<div class="row noprint">${button(ic("message-circle") + t("Share on WhatsApp"), "sharePlan()")}${button(ic("copy") + t("Copy summary"), "copyText(planText())")}${button(ic("printer") + t("Print or save PDF"), "window.print()")}</div>
<p>${t("Pay providers directly. Requests need acceptance and any advance verification.")}</p><p>${t("After the cutoff, cancellations are closed. Deposits are returned after damage checks. A request does not hold inventory.")}</p>
<form class="stack" onsubmit="event.preventDefault();submitPlan(this)">
${ls.some((l) => !l.kind) ? "" : input("venue", t("Venue name"), "", "text", "required minlength=3 maxlength=100") + `<small>Estimates from ${esc(data.origin)}. Use Edit search to change locality.</small>`}
${input("phone", t("Mobile number"), "", "tel", 'required pattern="[0-9]{10}" placeholder="10 digits · test only"')}
<label><input type="checkbox" required>${t("I agree to share my number only with these providers for this request")} — ${ls.map((l) => esc(l.name)).join(", ")}.</label><small>${t("Withdraw and erase your contact in Track booking. This does not cancel requests. Providers might have already seen your number.")}</small>
<button class="primary" ${ls.some((l) => l.quote.error) ? "disabled" : ""}>${t("Send request")}</button></form>`);
}
function planText() {
  const ls = data.cart,
    plain = (n) => (n == null ? tr("Confirm with provider") : "₹" + n.toLocaleString("en-IN")),
    total = sum(ls.map((l) => l.quote), "total");
  return [
    `${tr("My plan")} · ${city.name}`,
    `${tr(p.event)} · ${p.date} · ${tr(p.slot)} · ${p.guests} ${tr("Guests")}`,
    "",
    ...ls.map((l) => `• ${tr(cats[l.kind].name)}: ${l.name} — ${plain(l.quote.total)}`),
    "",
    `${tr("Estimated total")}: ${plain(total)} / ${plain(p.budget)}`,
    tr("Private preview. Listings, prices, availability and illustrations are fictional. Use test details only."),
  ].join("\n");
}
function sharePlan() {
  open("https://wa.me/?text=" + encodeURIComponent(planText()), "_blank", "noopener,noreferrer");
}
async function submitPlan(f) {
  let b = f.querySelector("button");
  b.disabled = true;
  try {
    let c = await api("request", {
      ...payload(),
      ...formData(f),
      signature: data.signature,
      source,
      consent: true,
    });
    sessionStorage.last = json(c);
    ids = [];
    data.cart = [];
    await track(c, true);
    await refresh();
  } finally {
    b.disabled = false;
  }
}
const json = JSON.stringify,
  last = () => JSON.parse(sessionStorage.last || "{}");
function trackForm() {
  let c = last();
  modal(
    `<h2>${t("Track booking")}</h2><form class="stack" onsubmit="event.preventDefault();track(formData(this))">${input("ref", t("Event reference"), c.ref, "text", "required") + input("key", t("Private code"), c.key, "password", "required")}<button class="primary">${t("Check status")}</button></form>`,
  );
}
const statusHelp = {
  Requested: "Waiting for the provider to review.",
  "Awaiting advance": "Accepted. Pay the advance directly to the provider to confirm.",
  Confirmed: "Booked for your date.",
  Declined: "The provider could not take this booking. Try another provider.",
  Cancelled: "You cancelled this service.",
};
async function track(c, fresh = false) {
  let r = await api("track", c);
  sessionStorage.last = json(c);
  modal(`<h2>${esc(c.ref)}</h2>${fresh ? `<div class="next"><h3>${t("What happens next")}</h3><ol><li>${t("Providers review your request and may ask for an advance.")}</li><li>${t("Status changes to Confirmed once they accept.")}</li><li>${t("Come back to Track booking any time with your reference and private code.")}</li></ol></div>` : ""}<p>${t("Save both details privately for tracking.")}</p>${t("Private code")} <code>${esc(c.key)}</code> ${button(ic("copy") + t("Copy details"), `copyText(${esc(json("Veduka · " + c.ref + " · " + c.key))})`, "noprint")}<hr>${esc(r.p.city)} · ${r.p.date} · ${t(r.p.slot)} IST<h3>${r.items.filter((i) => i.status === "Confirmed").length} / ${r.items.length} ${t("Confirmed")}</h3>
${r.items.map((i) => `<hr><b>${esc(i.l.name)}</b> <span class="pill ${i.status === "Confirmed" ? "good" : ""}">${t(i.status)}</span>${statusHelp[i.status] ? `<p><small>${t(statusHelp[i.status])}</small></p>` : ""}<p><a class="callLink" href="tel:${esc(i.phone)}">${ic("phone")}${t("Call")} ${esc(i.phone)}</a>${/WhatsApp/.test(i.l.contactVia || "") ? ` <a class="callLink" target="_blank" rel="noopener noreferrer" href="https://wa.me/91${esc(i.phone)}">${ic("message-circle")}${t("WhatsApp")}</a>` : ""}</p><details><summary>${t("Quote details")}</summary>${breakdown(i.l)}</details>${policy(i.l)}${i.cancel ? link("Cancel service", `changeBooking('cancel',${i.id})`) : ""}`).join("")}<hr><div class="row">${link("Check status", "track(last())", "primary")}${r.erased ? "Contact erased" : link("Erase contact", "changeBooking('erase')")}${button("Forget on this tab", "sessionStorage.removeItem('last');dialog.close()")}${button(ic("printer") + t("Print or save PDF"), "window.print()", "noprint")}</div>`);
}
async function changeBooking(op, id) {
  if (
    confirm(
      op === "erase"
        ? "Erase your number and venue name for this event? This cannot be undone."
        : "Cancel this service?",
    )
  ) {
    await api(op, { ...last(), id });
    track(last());
  }
}
function cannotOpen() {
  main.innerHTML = `<section><h1>Veduka</h1><p>We couldn’t load Veduka. Check your connection and try again.</p><button class="primary" onclick="location.reload()">Try again</button></section>`;
}
if (!staff && !register) start().catch(cannotOpen);

function priestInvite(id){
  const url=new URL("/register",location.origin);
  url.searchParams.set("service","priest");
  url.searchParams.set("city",city.id);
  if(id)url.searchParams.set("ref","PR-"+id);
  modal(`<div class="stack"><h2>${t("Refer a priest")}</h2>
    <p>Share this invitation so the priest can enter their own contact number and fees. ${id?"Your referral code is PR-"+id+".":"Approved priests can generate a personal code in their dashboard."}</p>
    <input aria-label="Invitation link" readonly id="priestURL" onclick="this.select()" value="${esc(url.href)}">
    ${button("Copy invitation link","copyPriestLink()","primary")}</div>`);
}
async function copyPriestLink(){
  const field=document.querySelector("#priestURL");
  field.select();
  try{await navigator.clipboard.writeText(field.value);toast("Invitation copied")}catch{toast("Select and copy the link above")}
}
