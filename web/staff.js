let dash,
  staffPage = 0;
function login() {
  nav();
  main.innerHTML = `<div class="wrap page" style="max-width:510px"><form class="panel stack" onsubmit="event.preventDefault();signIn(this)"><h2>Partner & admin access</h2>${input("u", "Username", "", "text", "required autocomplete=username") + input("password", "Password", "", "password", "required autocomplete=current-password")}<button class="primary">Sign in</button></form>${demo()}</div>`;
  icons();
}
async function signIn(f) {
  await api("login", formData(f));
  await dashboard();
}
function cityOptions(rows, value, fn) {
  return `<label>State · City<select aria-label="State and city" onchange="${fn}">${rows.map((c) => `<option value="${c.id}" ${value === c.id ? "selected" : ""}>${esc(c.state)} · ${esc(c.name)}</option>`).join("")}</select></label>`;
}
function registration(k = params.get("service")==="priest" ? cats.find(c=>c.name==="Priests").id : 0) {
  nav();
  main.innerHTML = `<div class="wrap page" style="max-width:800px"><h2>${cats[k].name==="Priests"?"Priest registration":"List your business"}</h2>${demo()}<div class="panel stack"><p>India · Apply for one city and service at a time. Your listing stays private until an admin approves it.</p><div class="fields">${cityOptions(config.cities, city.id, "pick(+this.value)")}<label>Category<select onchange="registration(+this.value)">${cats.map((c) => `<option value="${c.id}" ${c.id === k ? "selected" : ""}>${cat(c.id)}</option>`).join("")}</select></label></div>
${editor(k, {})}</div>${button("Withdraw pending application", "forget('withdraw')", "plain")}</div>`;
  icons();
}
function editor(k, l, inspect = false) {
  let areas = city.areas.map((a) => a.name),
    unit = cats[k].unit;
  function field(key, [label, type]) {
    if(cats[k].name==="Priests" && ["minimum","limit"].includes(key))return `<input type="number" hidden name="${key}" value="1">`;
    let value =
      l[key] ??
      {
        area: areas[0],
        lat: city.areas[0].lat,
        lon: city.areas[0].lon,
        minimum: 1,
        orders: 3,
        cutoff: 1,
        packGuests: 10,
        limit: 1,
        radius: 25,
      }[key] ??
      "";
    if (type === "areas")
      return select(key, label, areas, value).replace(
        "<select ",
        '<select onchange="baseCoords(this)" ',
      );
    if (Array.isArray(type)) return select(key, label, type, value);
    if (type === "multi")
      return `<fieldset class="full"><legend>${label}</legend>${cats
        .slice(1)
        .map(
          (c) =>
            `<label><input type="checkbox" name="bundle" value="${c.id}" ${l.bundle?.includes(c.id) ? "checked" : ""}>${cat(c.id)}</label>`,
        )
        .join("")}</fieldset>`;
    if (type === "textarea")
      return `<label class="full">${label}<textarea name="${key}" required maxlength="1500">${esc(value)}</textarea></label>`;
    if (["text", "optional"].includes(type))
      return input(
        key,
        label,
        value,
        "text",
        type === "text" ? "required maxlength=100" : "maxlength=100",
      );
    if (type === "coord")
      return input(key, label, value, "number", "required step=any");
    return input(
      key,
      label,
      value === "" && !type ? 0 : value,
      "number",
      type === "positive"
        ? "required min=1"
        : type === "nullable"
          ? "min=0"
          : "required min=0",
    );
  }
  let fieldsMap = Object.entries(fields(k, unit,cats[k].name,city.settings.events));
  return `<form class="editor stack" onsubmit="event.preventDefault();saveListing(this,${k},${l.id || 0})"><fieldset class="stack" ${inspect ? "disabled" : ""}>
<legend>${cat(k)} · ${esc(unit)} · GST ${city.settings.rules[k].tax}%</legend>
${cats[k].name==="Priests"?`<p>One ceremony per package. Add other ceremonies from your approved account so they share the same calendar. Choose Other only for a general service available for every event.</p>${register?input("referral","Referring priest code (optional)",params.get("ref")||"","text",'placeholder="PR-123" maxlength=18'):""}${register?`<fieldset class="stack"><legend>Other ceremonies you perform</legend><p><small>Add each ceremony with your dakshina per event. Each is reviewed separately and shares one calendar.</small></p><div id="moreCeremonies" class="stack"></div>${button("Add another ceremony","addCeremony()","plain")}</fieldset>`:""}`:""}<div class="fields">${fieldsMap
    .slice(0, 5)
    .map(([key, opt]) => field(key, opt))
    .join("")}</div>
<small>Enter exact map coordinates in decimal degrees. The initial point is the locality centre. Keep contact information out of public descriptions and photos.</small>
<details open><summary>Rates, stock & terms (₹)</summary><p>Enter zero only for included or waived fees. Cancellation means a full refund within 7 days before the specified cutoff. No cancellation afterwards.</p><div class="fields">${fieldsMap
    .slice(5)
    .map(([key, opt]) => field(key, opt))
    .join("")}</div></details>
<div class="fields">${input("phone", "Private contact number", l.phone, "tel", 'required pattern="[0-9]{10}" placeholder="10 digits"') + input("gst", "GSTIN if applicable", l.gst, "text", "maxlength=50")}</div>
${l.photo ? `<img src="${esc(l.photo)}" alt="Submitted photo">` : ""}<label>Package photo (optional)<input type="file" accept="image/png,image/jpeg,image/webp" name="upload"></label></fieldset>
${inspect ? `<p>Consent recorded ${esc(l.consent)} IST · ${esc(l.owner || "Pending account")}</p>` : `<label><input type="checkbox" required>I have permission to display this business, package, prices, location and photo. I consent to admin verification of my contact and GST details and sharing my number with customers only after a request.</label><button class="primary">${register ? "Submit for approval" : "Save for review"}</button>`}</form>`;
}
function addCeremony() {
  const box = document.querySelector("#moreCeremonies");
  if (!box) return;
  const row = document.createElement("div");
  row.className = "extraCeremony fields";
  row.innerHTML = `<label>Ceremony<select>${city.settings.events.map((e) => `<option>${esc(e)}</option>`).join("")}</select></label><label>Dakshina per event (₹)<input data-f="rate" type="number" min="1" required value="2100"></label><label>Duration (minutes)<input data-f="duration" type="number" min="1" max="1440" required value="60"></label><button type="button" class="plain" onclick="this.parentElement.remove()">Remove</button>`;
  box.append(row);
}
function baseCoords(el) {
  let a = city.areas.find((a) => a.name === el.value);
  el.form.lat.value = a.lat;
  el.form.lon.value = a.lon;
}
async function jpeg(file) {
  let img = await createImageBitmap(file),
    canvas = document.createElement("canvas"),
    scale = Math.min(1, 760 / Math.max(img.width, img.height));
  canvas.width = img.width * scale;
  canvas.height = img.height * scale;
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  return canvas.toDataURL("image/jpeg", 0.7);
}
async function saveListing(f, k, lid) {
  let { phone, gst, upload, referral, ...data } = formData(f);
  if (!k) data.bundle = new FormData(f).getAll("bundle").map(Number);
  else if (!f.km.value) data.km = null;
  let photo = upload?.size
    ? await jpeg(upload)
    : dash?.listings.find((l) => l.id === lid)?.photo || "";
  let x = {
    kind: k,
    referral:referral?.trim().toUpperCase(),
    city: city.id,
    lid,
    phone,
    gst,
    photo,
    data,
    consent: true,
  };
  if (!register) return act("save", x);
  let extras = cats[k].name === "Priests" ? [...f.querySelectorAll(".extraCeremony")].map((row) => ({
    ceremony: row.querySelector("select").value,
    rate: +row.querySelector("[data-f=rate]").value,
    duration: +row.querySelector("[data-f=duration]").value,
  })) : [];
  const seen = new Set([data.ceremony]);
  const extra = extras.filter((e) => !seen.has(e.ceremony) && seen.add(e.ceremony));
  let r = await api("register", x);
  const codes = [[data.ceremony, r]];
  for (const e of extra) {
    codes.push([e.ceremony, await api("register", { ...x, referral: undefined, data: { ...data, ...e } })]);
  }
  f.reset();
  f.querySelector("#moreCeremonies")?.replaceChildren();
  if (codes.length === 1) return receipt(r.key, "Pending review · #" + r.id, "withdraw");
  modal(`<h3>Pending review · ${codes.length} ceremonies</h3><p>Save each private code to withdraw that application.</p>${codes.map(([c, v]) => `<p><b>${esc(c)}</b> · #${v.id}<br><code>${esc(v.key)}</code></p>`).join("")}<hr>${button("Withdraw an application", "forget('withdraw')")}`);
}
function edit(id, k = 0) {
  let l = dash.listings.find((v) => v.id === id) || {};
  k = l.kind ?? k;
  modal(
    `<h3>${id ? esc(l.name) : "Add a package"}</h3>${id ? "" : `<label>Category<select onchange="edit(0,+this.value)">${cats.map((c) => `<option value="${c.id}" ${c.id === k ? "selected" : ""}>${cat(c.id)}</option>`).join("")}</select></label><p>Supplier packages share stock by category. Editing capacity updates all packages in that category. Create only one listing for each physical hall.</p>`}${editor(k, l, dash.admin)}`,
  );
}
async function act(op, d = {}) {
  let r = await api(op, { city: city?.id, ...d });
  dialog.close();
  if (op === "logout" || op === "password") {
    dash = null;
    staffPage = 0;
    login();
    return;
  }
  await dashboard(
    op === "newCity" ? r : city.id,
    op === "newCity" ? 0 : staffPage,
  );
  if (r.password)
    modal(
      `<h3>New password</h3><p>Save this password securely. It appears once.</p><code>${esc(r.u)} ${esc(r.password)}</code>`,
    );
  else toast("Saved");
}
function regionForm(newCity = false) {
  let c = city.settings;
  const areasText = newCity
    ? ""
    : city.areas
        .map((a) => [a.name, a.pin, a.lat, a.lon].join(", "))
        .join("\n");
  modal(`<h3>${newCity ? "New city · India" : esc(city.name) + " · Settings"}</h3>
<form class="stack editor" onsubmit="event.preventDefault();saveRegion(this,${newCity})">
${newCity ? `<div class="fields">${input("state", "State", "", "text", "required") + input("name", "City", "", "text", "required")}</div>` : `<div class="fields">${select("status", "City status", statuses, city.status) + input("threshold", "Verified providers per core category to go live", c.threshold, "number", "required min=1")}</div>`}
<label>Localities · one per line (name, pincode, latitude, longitude)<textarea required name="areas" placeholder="Locality, 123456, 16.45, 80.65">${esc(areasText)}</textarea></label>
${
  newCity
    ? ""
    : `<div class="fields">${select("currency", "Indian digit grouping", ["₹", "INR"], c.currency) + input("languages", "Languages · " + dash.languages.join(", "), c.languages.join(", "), "text", "required")}</div>
${input("events", "Event types, separated by commas", c.events.join(", "), "text", "required") + input("dates", "Optional sample dates (YYYY-MM-DD, comma separated)", c.dates.join(", "), "text", "")}
<h3>GST & automatic tier assignment</h3><p>Use base rates per pricing unit. Set upper limits for Essential and Comfort. Higher rates are Premium. Catering uses the weighted plate rate.</p>
${cats
  .map(({ id: k }) => {
    let r = c.rules[k];
    return `<fieldset class="fields"><legend>${cat(k)}</legend>${input("tax" + k, "GST %", r.tax, "number", "min=0 max=100 step=any required") + input("size" + k, "Small event up to", r.size) + ["small", "large"].map((g) => [0, 1].map((i) => input(g + i + "_" + k, g + " · " + tiers[i], r[g][i])).join("")).join("")}</fieldset>`;
  })
  .join("")}`
}
<button class="primary">${newCity ? "Create as Not live" : "Save settings"}</button></form>`);
}
function saveRegion(f, fresh) {
  let x = formData(f),
    split = (v) =>
      v
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    areas = x.areas
      .trim()
      .split("\n")
      .map((v) => {
        let [name, pin, lat, lon] = split(v);
        return { name, pin, lat: +lat, lon: +lon };
      });
  if (fresh) return act("newCity", { name: x.name, state: x.state, areas });
  let settings = {
    threshold: x.threshold,
    events: split(x.events),
    languages: split(x.languages),
    dates: split(x.dates),
    currency: x.currency,
    rules: cats.map(({ id: k }) => ({
      tax: x["tax" + k],
      size: x["size" + k],
      small: [x["small0_" + k], x["small1_" + k]],
      large: [x["large0_" + k], x["large1_" + k]],
    })),
  };
  act("settings", { settings, status: x.status, areas });
}
function tools() {
  let d = dash;
  return `<div class="panel stack">${mapsTool()}<hr><h3>Partner attribution</h3><small>Source · Visits · Event requests · Currently confirmed items</small>
${d.reports.map((r) => line(esc(r.source), [r.visits, r.requests, r.confirmed].join(" · "))).join("") || "<p>No visits yet</p>"}
<hr>${line("Commission recorded", money(sum(d.items, "commission")))}${line("Site visits", sum(d.items, "visited"))}${line("Enquiries", d.items.filter((r) => r.ref).length)}
<div class="row">${button("City settings & tiers", "regionForm()")}${d.root ? button("New city", "regionForm(true)") : ""}</div>
${d.root ? `<details><summary>Add a service across cities</summary><form class="row" onsubmit="event.preventDefault();act('category',formData(this))">${input("name", "Category name", "", "text", "required maxlength=40") + select("unit", "Pricing unit", units, units[0])}<button>Add category</button></form></details>` : ""}
${d.removals.map((r) => line("Removal requested · " + esc(r.u) + " · " + esc(r.requested), button("Erase provider details", `if(confirm('Remove profile and access permanently?'))act('closeProvider',{user:'${r.u}'})`))).join("")}
<details><summary>Access & onboarding</summary><form class="row" onsubmit="event.preventDefault();act('create',formData(this))">${input("user", "Username", "", "text", 'required pattern="[a-z0-9_-]{3,32}"') + select("role", "Role", d.root ? ["provider", "city"] : ["provider"], "provider")}<button>Create account</button></form>
${d.users.map((v) => line(esc(v.u) + " · " + v.role, button("Reset password", `if(confirm('Reset this password?'))act('reset',{user:'${v.u}'})`) + button(v.active ? "Disable" : "Enable", `act('toggle',{user:'${v.u}'})`) + (v.role === "city" ? button(v.assigned ? "Unassign city" : "Assign city", `act('assign',{user:'${v.u}',revoke:${!!v.assigned}})`) : ""))).join("")}</details>
<details><summary>City launch waitlist (${d.waits.length})</summary><p>Use only for this city's launch notification.</p>${d.waits.map((r) => line(esc(r.name) + " · " + esc(r.consent), esc(r.contact))).join("")}</details>
<details><summary>Booking history · IST</summary>${d.history.map((r) => `<p>#${r.id} ${esc(r.at)} · ${esc(r.actor)} · ${esc(r.status)}</p>`).join("")}</details></div>`;
}
function block(lid) {
  let l = dash.listings.find((v) => v.id === lid),
    k = l.kind;
  modal(
    `<h3>Offline commitment</h3><form class="stack" onsubmit="event.preventDefault();let v=formData(this);act('block',{lid:${lid},p:v,stock:[v.units??1,v.chairs||0,v.tables||0,v.orders||0]})">${input("date", "Date", "", "date", "required") + select("slot", "Slot · IST", slots, "Full day") + (k ? input("units", ["", "Plates", "Tents", "Packs", "Crews"][k] || "Units", 1) : "") + (k === 1 ? input("orders", "Order slots · " + l.orders + " total", 1) : "") + (k === 2 ? input("chairs", "Chairs", 0) + input("tables", "Tables", 0) : "")}<button class="primary">Block inventory</button></form>`,
  );
}
function item(r) {
  let l = JSON.parse(r.snapshot),
    v = JSON.parse(r.plan || "null"),
    id = r.id;
  let update = (status, text) =>
    button(
      text,
      `act('status',{lid:${l.id},id:${id},status:'${status}',verified:${r.status === "Awaiting advance"}})`,
      "primary",
    );
  return `<article><small>#${id} · ${esc(r.ref || "Offline block")} · ${esc(l.name)}</small><h3>${r.date} · ${r.slot}</h3><p class="pill">${esc(r.status)}</p>
${v ? `<p>${esc(v.event)} · ${v.guests} guests · ${esc(v.venue)} · ${esc(v.area)} ${r.phone ? "· " + esc(r.phone) : ""}</p><details><summary>Requested package</summary>${details(l) + breakdown(l)}</details>` : `<p>Units ${r.a} · Chairs ${r.b} · Tables ${r.c} · Orders ${r.orders}</p>`}
${dash.admin ? (v ? `<form onsubmit="event.preventDefault();act('record',{id:${id},...formData(this)})">${input("amount", "Commission recorded (₹)", r.commission)}<label><input name="visited" type="checkbox" ${r.visited ? "checked" : ""}> Site visit completed</label><button>Save record</button></form>` : "") : `<div class="row">${r.status === "Blocked" ? update("Released", "Release block") : ["Requested", "Awaiting advance"].includes(r.status) ? (r.status === "Awaiting advance" ? update("Confirmed", "Verify " + money(l.advance) + " received & confirm") : l.advance ? update("Awaiting advance", "Accept · await advance") : update("Confirmed", "Accept & confirm")) + update("Declined", "Decline") : ""}</div>`}</article>`;
}
function calendar(date) {
  document.querySelector("#bookings").innerHTML =
    dash.items
      .filter((r) => !date || r.date === date)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(item)
      .join("") || "No bookings or blocks.";
}
function passwordForm() {
  modal(
    `<form class="stack" onsubmit="event.preventDefault();act('password',formData(this))"><h3>Change password</h3>${input("current", "Current password", "", "password", "required") + input("password", "New password", "", "password", "required minlength=14")}<button>Update and sign out</button></form>`,
  );
}
async function dashboard(id, n = 0) {
  dash = await api("dashboard", { city: id, page: n });
  if (!dash) return login();
  city = dash.city;
  cats = dash.cats;
  staffPage = n;
  nav();
  main.innerHTML = `<div class="wrap page stack"><div class="row between"><h2>${esc(dash.u)} · ${dash.root ? "Super admin" : dash.admin ? "City admin" : "Partner dashboard"}</h2>${button("Refresh", "dashboard(city.id,staffPage)") + button("Password", "passwordForm()") + button("Sign out", "act('logout')")}</div>
${dash.root ? button("Vendor leads · Andhra Pradesh", "openLeads()", "primary") : ""}
${cityOptions(dash.cities, city.id, "dashboard(+this.value)")}${demo()}
${dash.admin ? tools() : button("Add listing or package", "edit(0)", "primary")}
<h3>Listings & approvals</h3><div class="grid">${dash.listings.map((l) => `<article><small>${esc(l.owner || "New application")} · ${cat(l.kind)} · ${esc(l.area)}</small><h3>${esc(l.name)}</h3>${cats[l.kind].name==="Priests"?`<b>${esc(l.ceremony)} · ₹${l.rate.toLocaleString("en-IN")} per event</b>${l.priestRef?"<p>Referred by "+esc(l.priestRef)+"</p>":""}${l.verified?button("Refer another priest","priestInvite("+l.id+")"):""}`:""}<p>${l.verified ? "Approved · " + l.verified : "Pending approval"}</p>${l.stale ? '<p class="warn">Price check due. Review rates and resubmit.</p>' : ""}<div class="row">${button(dash.admin ? "Inspect" : "Edit", `edit(${l.id})`)}${dash.admin ? button(l.verified ? "Unlist" : "Verify & approve", `act('approve',{id:${l.id}})`) + (!l.owner ? button("Reject", `act('reject',{id:${l.id}})`) : "") : button("Block offline", `block(${l.id})`)}</div></article>`).join("")}</div>
<div class="row">${n ? button("Previous", `dashboard(city.id,${n - 1})`) : ""}${dash.more ? button("More listings", `dashboard(city.id,${n + 1})`) : ""}</div>
<h3>Calendar & enquiries · IST</h3><div class="row">${input("filter", "Filter by date", "", "date", 'onchange="calendar(this.value)"')}${button("All dates", "dashboard(city.id)")}</div><div class="grid" id="bookings"></div>${dash.admin ? "" : dash.removals.length ? "<p>Removal pending administrator review.</p>" : button("Request profile deletion", "if(confirm('Unlist all packages and request profile removal?'))act('removeProvider')", "plain")}</div>`;
  calendar("");
  icons();
}
if (staff) dashboard().catch(cannotOpen);
if (register) start().catch(cannotOpen);

let placesResult = [],
  mapsVersion = 0;
function mapsTool() {
  return `<details><summary>Google Maps · Find halls & suppliers</summary><p>Review nearby businesses and photos separately from sample listings. Verify details and get permission before onboarding.</p>
 <form class="stack" onchange="updateGoogleLink(this)" onsubmit="event.preventDefault();discoverPlaces(this)">
 <div class="fields">${select(
   "kind",
   "Service",
   cats.map((c) => c.id),
   0,
   cats.map((c) => c.name),
 )}${select(
   "area",
   "Search within 50 km of",
   city.areas.map((a) => a.name),
   city.areas[0].name,
 )}</div>
 <div class="row"><button class="primary" ${dash.googleEnabled ? "" : "disabled"}>Search Google Places</button><div data-maps>${mapLink(cats[0], city.areas[0])}</div></div>
 <p>${dash.googleEnabled ? "Live API requests may incur Google charges." : "Live results require a server-side Google Places key."} External Google Maps results may extend beyond 50 km.</p></form>
 <div class="googleResults stack"></div></details>`;
}
function updateGoogleLink(f) {
  mapsVersion++;
  f.querySelector("[data-maps]").innerHTML = mapLink(
    cats[+f.kind.value],
    city.areas.find((a) => a.name === f.area.value),
  );
  document.querySelector(".googleResults").innerHTML = "";
  icons();
}
function credit(name, url) {
  return typeof url === "string" && url.startsWith("https://")
    ? `<a href="${esc(url)}" target="_blank" rel="noreferrer noopener">${esc(name)}</a>`
    : esc(name);
}
async function discoverPlaces(f) {
  let panel = document.querySelector(".googleResults"),
    v = ++mapsVersion;
  panel.textContent = "Searching…";
  try {
    const query = { kind: +f.kind.value, city: city.id, area: f.area.value };
    let rows = await api("places", query);
    if (v !== mapsVersion || !panel.isConnected) return;
    placesResult = rows.map((r) => ({ ...r, query }));
    panel.innerHTML =
      '<div class="credit">Google Maps · live results, unverified for booking</div>' +
      (rows
        .map(
          (
            r,
            i,
          ) => `<article><h3>${credit(r.name, r.url)}</h3><small>${r.km.toFixed(2)} km · ${esc(r.address)}</small>
 <div class="credit">${r.credits.map((a) => credit(a.provider, a.providerUri)).join(" ")}</div>
 <div class="row">${r.photos.map((photo, j) => button("Photo " + (j + 1), `viewPlacePhoto(${i},${j},this)`)).join("")}</div><div class="shot"></div></article>`,
        )
        .join("") || "<p>No Google results within 50 km.</p>");
  } catch (e) {
    panel.textContent = e.message;
  }
}
async function viewPlacePhoto(i, j, btn) {
  let r = placesResult[i],
    photo = r.photos[j],
    panel = btn.closest("article").querySelector(".shot");
  panel.textContent = "Loading photo…";
  try {
    let src = await api("placePhoto", { ...r.query, photo });
    panel.innerHTML = `<img src="${esc(src)}" alt="${esc(r.name)}"><div class="credit">Google Maps · ${photo.authors.map((a) => credit(a.displayName, a.uri)).join(", ")}</div>`;
  } catch (e) {
    panel.textContent = e.message;
  }
}

let leadRows=[];
const stages=["New","Reviewing","Follow up","Declined","Archived"];
async function openLeads(){
  leadRows=await api("vendorLeads");
  const options=k=>["All",...new Set(leadRows.map(r=>r[k]).sort())];
  main.innerHTML=`<div class="wrap page stack">
    <div class="row between"><h2>Vendor leads</h2>${button("Back to dashboard","dashboard(city.id,staffPage)")}</div>
    <p>Andhra Pradesh · ${leadRows.length} imported businesses · Super admin only</p>
    <p>These leads are unverified. Consent and GPS coordinates are missing. Review notes stay private. Changing a stage never publishes a listing.</p>
    <form id="leadFilters" class="fields" oninput="renderLeads()" onsubmit="event.preventDefault()">
    ${select("city","City",options("city"),"Vijayawada")}
    ${select("category","Category",options("category"),"All")}
    ${select("stage","Review stage",["All",...stages],"All")}
    ${select("quality","Data check",["All","Mobile available","Mobile needed","Flagged","Pilot file"],"All")}
    ${input("query","Name, area or phone","","search","")}
    </form><div id="leadResults" class="stack"></div></div>`;
  renderLeads();
}
function renderLeads(page=0){
  const f=formData(document.querySelector("#leadFilters"));
  const matches=leadRows.filter(r=>["city","category","stage"].every(k=>f[k]==="All"||r[k]===f[k])
    && [r.name,r.Locality,r.Address,...r.phones].join(" ").toLowerCase().includes(f.query.trim().toLowerCase())
    && ({"All":true,"Mobile available":r.phones.length,"Mobile needed":!r.phones.length,"Flagged":r.flags.length,"Pilot file":r.pilot})[f.quality]);
  const start=page*12;
  const site=(url,label)=>/^https:\/\//i.test(url||"")?`<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${label}</a>`:"";
  document.querySelector("#leadResults").innerHTML=`
  <div class="row between"><b>${matches.length? (start+1)+"–"+Math.min(start+12,matches.length)+" of "+matches.length:"No matching leads"}</b>
  ${page?button("Previous","renderLeads("+(page-1)+")"):""}${matches.length>start+12?button("Next","renderLeads("+(page+1)+")"):""}</div>
  <div class="leadCards">${matches.slice(start,start+12).map(r=>`<article class="stack">
  <small>${esc(r.city)} · ${esc(r.sub||r.category)}</small><h3>${esc(r.name)}</h3>
  <div>${esc(r.Address||r.Locality)}</div><b>${esc(r.phones.join(" · "))}</b>
  ${r.flags.length?'<small class="warn">'+esc(r.flags.join(" · "))+'</small>':""}
  <details><summary>${esc(r.stage)} · Review lead</summary>
  <form class="stack" onsubmit="event.preventDefault();saveLead(this,${r.id},${page})">
  <small>${r.pilot?"Vijayawada pilot":"AP directory"} · ${r.sources} source record(s)</small>
  ${esc([r.Email,r.ServicesOffered,r.Notes].filter(Boolean).join(" · "))}
  <div class="row">${site(r.GoogleMapsURL,"Map")}${site(r.WebsiteURL,"Website")}</div>
  ${select("stage","Stage",stages,r.stage)}
  <label>Private review notes<textarea name="note" maxlength="500">${esc(r.note)}</textarea></label>
  <button class="primary">Save review</button></form></details></article>`).join("")}</div>`;
}
async function saveLead(form,id,page){
  const changes=formData(form);
  await api("reviewLead",{id,...changes});
  Object.assign(leadRows.find(r=>r.id===id),changes);
  renderLeads(document.querySelector("#leadFilters").elements.stage.value==="All"?page:0);
  toast("Review saved");
}
