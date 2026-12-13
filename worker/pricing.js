const { tiers } = require("./web/model");
function preciseKm(a, b, x, y) {
  let r = Math.PI / 180,
    h =
      Math.sin(((a - x) * r) / 2) ** 2 +
      Math.cos(a * r) * Math.cos(x * r) * Math.sin(((b - y) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
function distance(...args) {
  return Math.round(preciseKm(...args) * 100) / 100;
}
function price(l, p, hall, food, left, duplicate, rules) {
  let k = l.kind,
    option = p.choices[l.id] || {},
    q =
      option.qty ??
      (k === 3
        ? Math.max(l.minimum, Math.ceil(p.guests / l.packGuests))
        : k > 4 && l.unit === "per plate"
          ? p.guests
          : 1),
    veg = p.veg ?? p.guests - p.non,
    plates = veg + p.non,
    qty = k === 0 ? 1 : k === 1 ? plates : q,
    chairs = k === 2 ? Math.max(0, p.chairs - (hall?.included || 0)) : 0,
    tables = k === 2 ? Math.max(0, p.tables - (hall?.incTables || 0)) : 0,
    stock = [qty, chairs, tables, k === 1 ? 1 : 0],
    lines = {},
    error = "";
  if (!k) {
    let hours = p.hours + p.over;
    if (p.hourly) lines[p.hours + " hours × ₹" + l.hour] = p.hours * l.hour;
    else
      lines[p.slot + " hire"] = [l.rate, l.evening, l.day][
        ["Morning", "Evening", "Full day"].indexOf(p.slot)
      ];
    if (p.over) lines[p.over + " extra hours"] = l.overtime * p.over;
    if (p.ac)
      lines["AC · " + l.acUnit] = l.ac * (l.acUnit === "per hour" ? hours : 1);
    if (l.electric !== "Included")
      lines["Power · " + l.electric] =
        (l.electric === "Per unit" ? p.power : 1) * l.energy;
    lines.Cleaning = l.fee;
    lines.Rooms = l.rooms;
    lines.Parking = l.parking;
    if (food) lines["Outside catering"] = l.outside;
    if (p.guests > l.limit) error = "Above hall capacity";
  }
  if (k === 1) {
    lines[veg + " veg × ₹" + l.rate] = veg * l.rate;
    if (p.non) {
      if (!l.second) error = "Pure Veg only";
      else lines[p.non + " non-veg × ₹" + l.second] = p.non * l.second;
    }
  }
  if (k === 2) {
    lines[q + " tents × ₹" + l.rate] = q * l.rate;
    lines[chairs + " chairs × ₹" + l.second] = chairs * l.second;
    lines[tables + " tables × ₹" + l.third] = tables * l.third;
  }
  if (k >= 3) lines[q + " × ₹" + l.rate + " " + l.unit] = q * l.rate;
  if (k) {
    lines["Fixed fee / setup"] = l.fee;
    lines["Travel · " + l.kmAway + " km"] =
      l.km === null ? null : Math.round(l.km * l.kmAway);
    if (qty < l.minimum) error = "Minimum order " + l.minimum;
    if (l.kmAway > l.radius) error = "Outside service radius";
    if (hall?.bundle.includes(k)) error = "Already included in hall";
  }
  let h = k === 0 ? l : hall;
  if (h && (k === 1 || (k === 0 && food))) {
    if (h.policy === "In-house only")
      error = "Hall does not allow outside catering";
    if (h.policy === "Veg only" && p.non) error = "Hall allows veg only";
  }
  if (k === 1 && duplicate) error = "Another order already serves this venue";
  if (stock.some((v, i) => v > left[i])) error = "Fully booked for this slot.";
  let extra = option.extra ? l.extraRate : 0,
    sub = Object.values(lines).reduce((s, v) => s + v, extra),
    tax = Math.round((sub * rules.tax) / 100),
    bounds = rules[p.guests <= rules.size ? "small" : "large"],
    rate =
      k === 1
        ? (veg * l.rate + p.non * l.second) / plates
        : k === 0
          ? Object.values(lines)[0]
          : l.rate;
  return {
    lines,
    stock,
    tax,
    gst: rules.tax,
    extra,
    deposit: l.deposit * (k === 3 ? q : 1),
    unknown: Object.values(lines).includes(null),
    total: sub + tax,
    error,
    tier: tiers[rate <= bounds[0] ? 0 : rate <= bounds[1] ? 1 : 2],
    qty,
  };
}
module.exports = { price, distance, preciseKm };
