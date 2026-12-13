const slots = ["Morning", "Evening", "Full day"],
  tiers = ["Essential", "Comfort", "Premium"],
  units = ["per plate", "per hour", "per day", "per piece", "flat package"],
  policies = ["Outside allowed", "In-house only", "Veg only"],
  power = ["Included", "Per unit", "Flat fee", "Generator"],
  statuses = ["Pilot", "Live", "Not live"];
function fields(k, unit, category, events) {
  let map = {
    name: ["Business / package name", "text"],
    area: ["Locality", "areas"],
    lat: ["Latitude", "coord"],
    lon: ["Longitude", "coord"],
    details: [
      "Package contents & policies · " +
        ({
          0: "parking, rooms, kitchen, accessibility, inclusions, décor rules, music cutoff (IST)",
          1: "menu, staff & minimums",
          2: "area, chair & table types, rental hours, setup & teardown",
          3: "sealed pack size and delivery window",
          4: "speakers, mics, DJ, lights, duration, operator, setup, teardown & power",
        }[k] || "duration & inclusions"),
      "textarea",
    ],
    rate: [
      ["Morning hire (non-AC)", "Veg per plate", "Per tent", "Per pack"][k] ||
        "Rate " + unit,
      "positive",
    ],
    limit: [
      [
        "Guest capacity",
        "Total plates per slot",
        "Tent stock",
        "Pack stock",
        "Crew capacity",
      ][k] || "Stock or capacity",
      "positive",
    ],
  };
  if (k === 0)
    Object.assign(map, {
      evening: ["Evening hire", "positive"],
      day: ["Full-day hire", "positive"],
      hour: ["Hourly rate", "positive"],
      overtime: ["Extra hour"],
      setup: ["Setup hours"],
      cleanup: ["Cleanup hours"],
      ac: ["AC surcharge"],
      acUnit: ["AC billing", ["per hour", "per day"]],
      electric: ["Electricity", power],
      energy: ["Power rate"],
      fee: ["Cleaning"],
      parking: ["Parking fee"],
      rooms: ["Rooms fee"],
      outside: ["Outside catering fee"],
      policy: ["Food policy", policies],
      included: ["Included chairs"],
      incTables: ["Included tables"],
      bundle: ["Included service categories", "multi"],
    });
  else
    Object.assign(map, {
      radius: ["Service radius (km)", "positive"],
      km: ["Travel ₹/km · blank if unknown", "nullable"],
      fee: ["Fixed travel / setup fee"],
      minimum: ["Minimum units", "positive"],
    });
  if (k === 1)
    Object.assign(map, {
      second: ["Non-veg per plate · 0 for Pure Veg"],
      orders: ["Max concurrent orders (1–3)", "positive"],
    });
  if (k === 2)
    Object.assign(map, {
      second: ["Chair rate"],
      third: ["Table rate"],
      seats: ["Chair stock"],
      desks: ["Table stock"],
    });
  if (k === 3) map.packGuests = ["Suggested guests per pack", "positive"];
  if(category==="Priests") Object.assign(map,{
    name:["Priest name","text"],details:["Rituals, materials included and family arrangements","textarea"],
    ceremony:["Ceremony",events],spoken:["Languages","text"],experience:["Years of experience"],contactVia:["Preferred contact",["Call","WhatsApp","Call or WhatsApp"]],duration:["Duration in minutes","positive"],
    rate:["Dakshina per event (₹)","positive"],fee:["Fixed travel fee (₹)"]
  });
  return {
    ...map,
    deposit: [k === 3 ? "Refundable deposit per pack" : "Refundable deposit"],
    advance: ["Required advance"],
    cutoff: ["Cancellation cutoff in days", "positive"],
    extraName: ["Optional extra", "optional"],
    extraRate: ["Extra price"],
  };
}
if (typeof module !== "undefined")
  module.exports = { fields, slots, tiers, units, statuses };
