// A filter is opt-in. Unpriced offers are visible until a range is applied.
let budgetDraft = {},
  nearby = [],
  budgetRequest = 0;
function currentCentre() {
  return (
    p.location || city.areas.find((a) => a.name === p.area) || city.areas[0]
  );
}
function mapsUrl(category, point) {
  let text = category.name + " near " + point.lat + "," + point.lon;
  return (
    "https://www.google.com/maps/search/?api=1&query=" +
    encodeURIComponent(text)
  );
}
function mapLink(category, centre) {
  return `<a class="mapLink" href="${esc(mapsUrl(category, centre))}" target="_blank" rel="noopener noreferrer" title="Google Maps opens separately and may show results beyond 50 km">${ic("map")}${category.id ? "Google Maps" : t("Hall photos on Google Maps")}${ic("arrow-up-right")}</a>`;
}
function centreButton() {
  return button(
    ic("locate-fixed") +
      esc(p.location ? (p.location.name || (config.languages[lang]["Venue point"] || "Venue point")) : currentCentre().name) + (p.location?.accuracy ? " · GPS ±"+p.location.accuracy+" m" : "") +
      " · 50 km " +
      ic("chevron-down"),
    "locationForm()",
    "plain pointBtn",
  );
}
function budgetBtn() {
  let count = Object.keys(p.ranges || {}).length;
  return button(
    ic("sliders-horizontal") +
      t("Service budgets") +
      (count ? " (" + count + ")" : ""),
    "allBudgets()",
    "tierBtn",
  );
}
function homeTools() {
  const label=p.location?.name || (p.location ? t("Venue point") : currentCentre().name);
  const accuracy=p.location?.accuracy ? " · GPS ±"+p.location.accuracy+" m" : "";
  return `<div class="searchTools row between"><span class="searchOrigin">${ic("map-pin")}${esc(label)}${accuracy} · 50 km</span>${budgetBtn()}</div>`;
}
function resultsTools() {
  let hall = kind && data.cart.find((l) => l.kind === 0);
  return `<section class="filters"><div class="row between">${hall ? `<span class="distanceTag">${ic("map-pin")}${esc(hall.name)} · 50 km</span>` : centreButton()}${mapLink(cats[kind], hall || currentCentre())}</div>${meter(kind, data.band, p.ranges?.[kind], false)}</section>`;
}
function rangeTop(band, range) {
  let high = band.high || p.budget;
  let step = 10 ** Math.max(2, Math.floor(Math.log10(Math.max(1, high))) - 1);
  return Math.max(1000, Math.ceil((high * 1.1) / step) * step, range?.[1] || 0);
}
function meter(k, band, range, draft) {
  let max = rangeTop(band, range),
    [a, b] = range || [0, max],
    label = cat(k);
  let step =
    [10000, 5000, 1000, 500, 100, 50, 10, 5, 1].find(
      (n) => max >= n * 180 && max % n === 0 && a % n === 0 && b % n === 0,
    ) || 1;
  return `<div class="budgetMeter" data-kind="${k}" data-max="${max}" data-draft="${+draft}">
 <div class="row between"><div class="budgetTitle">${ic("indian-rupee")}${label}${draft ? "" : " · " + t("Budget")}</div><button type="button" class="resetRange plain" onclick="resetRange(this)">${t("Reset")}</button></div>
 <div class="rangeValues"><output>${money(a)}</output><span>${t("to")}</span><output>${money(b)}</output></div>
 <div class="rail" style="--start:${(a * 100) / max}%;--end:${(b * 100) / max}%" onclick="railClick(event)">
 ${[a, b].map((v, i) => `<input type="range" aria-label="${label} ${i ? "maximum" : "minimum"}" aria-valuetext="${money(v)}" data-index="${i}" value="${v}" min="0" max="${max}" step="${step}" oninput="slide(this)" onchange="commitRange(this)">`).join("")}</div>
 <div class="rangeHint">${band.low === null ? t("No complete quotes nearby") : t("Nearby quotes") + " · " + money(band.low) + (band.high !== band.low ? " – " + money(band.high) : "")}${band.unknown ? " · " + band.unknown + " " + t("unpriced") : ""}</div></div>`;
}
function slide(input) {
  const m = input.closest(".budgetMeter"),
    [lo, hi] = m.querySelectorAll("input"),
    max = +m.dataset.max;
  if (input === lo) lo.value = Math.min(+lo.value, +hi.value);
  else hi.value = Math.max(+hi.value, +lo.value);
  const rail = m.querySelector(".rail");
  rail.style.setProperty("--start", (lo.value * 100) / max + "%");
  rail.style.setProperty("--end", (hi.value * 100) / max + "%");
  [lo, hi].forEach((el, i) => {
    let value = money(+el.value);
    m.querySelectorAll("output")[i].textContent = value;
    el.setAttribute("aria-valuetext", value);
    el.style.zIndex = el === input ? 2 : 1;
  });
}
function railClick(e) {
  if (e.target !== e.currentTarget) return;
  let rail = e.currentTarget,
    [lo, hi] = rail.querySelectorAll("input"),
    box = rail.getBoundingClientRect();
  let val = ((e.clientX - box.left - 12) / (box.width - 24)) * lo.max;
  let slider = val <= (+lo.value + +hi.value) / 2 ? lo : hi;
  slider.value = Math.round(val);
  slide(slider);
  commitRange(slider);
}
async function commitRange(el, reset = false) {
  let m = el.closest(".budgetMeter"),
    k = +m.dataset.kind,
    draft = +m.dataset.draft;
  let target = draft ? budgetDraft : (p.ranges ??= {}),
    [a, b] = Array.from(m.querySelectorAll("input"), (s) => +s.value);
  if (reset || (!a && b === +m.dataset.max)) delete target[k];
  else target[k] = [a, b];
  if (draft) {
    if (reset) m.outerHTML = meter(k, nearby[k], null, true);
    icons();
    return;
  }
  page = 0;
  compare = [];
  let focus = el.dataset.index;
  await refresh();
  if (focus)
    document
      .querySelector(`.budgetMeter input[data-index="${focus}"]`)
      ?.focus({ preventScroll: true });
}
function resetRange(btn) {
  commitRange(btn, true);
}
async function allBudgets() {
  if (!ready()) return;
  const request = ++budgetRequest;
  let r = await api("bands", payload());
  if (request !== budgetRequest) return;
  nearby = r;
  budgetDraft = { ...p.ranges };
  showBudgets();
}
function showBudgets() {
  modal(`<h2>${t("Service budgets")}</h2><p>${money(p.budget)} · ${esc(city.name)} · 50 km</p>
 <small>${t("Drag both ends to filter event costs, including tax and delivery. Deposits are separate. Unpriced offers are hidden when a filter is active.")}</small>
 <div class="meterList">${cats.map((c) => meter(c.id, nearby[c.id], budgetDraft[c.id], true)).join("")}</div>
 <div class="row between applyRanges">${button(t("Reset all"), "budgetDraft={};showBudgets()", "plain")}${button(t("Apply budgets") + ic("check"), "applyBudgets()", "primary")}</div>`);
}
function applyBudgets() {
  p.ranges = budgetDraft;
  page = 0;
  compare = [];
  dialog.close();
  if (view === "home") home();
  else refresh();
}
function devicePoint(btn, street=true) {
  const fail=()=>{btn.disabled=false;btn.textContent=t("Try again");toast(t("Choose your city and locality manually."))};
  if(!navigator.geolocation) return fail();
  btn.disabled=true;
  btn.textContent=t("Locating…");
  navigator.geolocation.getCurrentPosition(async ({coords})=>{
    if(!dialog.open || !btn.isConnected)return;
    const lat=coords.latitude, lon=coords.longitude;
    const match=nearestArea(lat,lon,config.cities.filter(c=>c.status!=="Not live"));
    if(!match || lat<6 || lat>38 || lon<67 || lon>98){
      fail();return;
    }
    const {c,a}=match;
    const accuracy=Math.ceil(coords.accuracy);
    let label="";
    if(street){
      btn.textContent=t("Finding street…");
      try {label=(await api("street",{lat,lon})).street || ""}catch{}
    }
    if(!dialog.open || !btn.isConnected)return;
    modal(`<form class="stack" id="confirmGPS">
      <h2>${t("Confirm location")}</h2>
      <p>${esc(c.name)} · ${t("Nearest locality")} · ${esc(a.name)}</p>
      <label>${t("Street or landmark")}<input name="street" maxlength="120" value="${esc(label)}" placeholder="${t("Optional")}"></label>
      ${street ? '<small>'+(label?t("Check the suggested street."):t("Street unavailable. GPS still works."))+' <a target="_blank" rel="noopener noreferrer" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> · Photon</small>':""}
      <div class="gpsInfo">${lat.toFixed(6)}, ${lon.toFixed(6)} · GPS ±${accuracy} m
      ${accuracy>100?'<p>'+t("Low accuracy. Enable precise location and retry.")+'</p>':""}</div>
      <p>${t("The 50 km radius uses GPS. Editing the street only changes its label.")}</p>
      ${match.km>50?'<p>'+t("Outside coverage. Nearby results may be limited.")+'</p>':""}
      <button class="primary">${t("Use this point")}</button>
      ${button(t("Try again"),"devicePoint(this,"+street+")","plain")}
    </form>`);
    document.querySelector("#confirmGPS").onsubmit=async e=>{
      e.preventDefault();
      const name=e.target.elements.street.value.trim();
      const selectedEvent=p.event;
      if(c.id!==city.id){
        if(ids.length && !confirm("Switch to "+c.name+" and clear selected services?"))return;
        await pick(c.id);
        if(city.settings.events.includes(selectedEvent))p.event=selectedEvent;
      }
      p.area=a.name;
      compare=[];
      locate({lat,lon,name:name||"GPS",accuracy});
    };
  },()=>{if(btn.isConnected && dialog.open)fail()}, {enableHighAccuracy:true,timeout:20000,maximumAge:0});
}
function nearestArea(lat,lon,cities){
  let closest;
  for(const c of cities) for(const a of c.areas){
    const rad=Math.PI/180;
    const km=12742*Math.asin(Math.sqrt(Math.sin((lat-a.lat)*rad/2)**2+Math.cos(lat*rad)*Math.cos(a.lat*rad)*Math.sin((lon-a.lon)*rad/2)**2));
    if(!closest || km<closest.km) closest={c,a,km};
  }
  return closest;
}
function serviceGroups(){
  const groups=[
    ["Venue & setup",0,["Function Halls","Priests","Tents & Chairs","Decoration"]],
    ["Food & drinks",1,["Catering","Drinking Water"]],
    ["Entertainment",4,["Live singers","Bhajana groups","Dance groups","DJ & lighting","Sound System"]],
    ["Planning & hosting",2,["Program management","Anchors & MCs","Kitty party hosts"]],
    ["Photos & styling","generic",["Photography","Mehendi artists"]]
  ];
  const remaining=new Set(cats);
  const result=groups.map(([title,image,names])=>{
    const items=names.map(name=>cats.find(c=>c.name===name)).filter(Boolean);
    items.forEach(c=>remaining.delete(c));
    return {title,image,items};
  }).filter(g=>g.items.length);
  if(remaining.size)result.push({title:"Other",image:"generic",items:[...remaining]});
  return result;
}
function serviceDirectory(){
  return serviceGroups().map(({title,image,items},i)=>
    `<section class="serviceGroup"><div style="background:${colors[i%5]}"><h3>${t(title)}</h3><img src="/${image}.svg" alt=""></div>${items.map(c=>button(cat(c.id)+ic("chevron-right"),'browse('+c.id+')','plain')).join("")}</section>`
  ).join("");
}
function serviceChoices(){
  const selected=new Set(data.cart.map(l=>l.kind));
  if(view==="results")selected.add(kind);
  return serviceGroups().map(({title,items})=>
    `<fieldset class="planGroup"><legend>${t(title)}</legend>${items.map(c=>`<label><input type="checkbox" name="kinds" value="${c.id}" ${selected.has(c.id)?"checked":""}>${cat(c.id)}</label>`).join("")}</fieldset>`
  ).join("");
}
