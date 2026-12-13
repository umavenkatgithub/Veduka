const { fields } = require("./web/model");
const categories = [
  "Function Halls",
  "Catering",
  "Tents & Chairs",
  "Drinking Water",
  "Sound System",
].map((name, id) => ({
  id,
  name,
  unit: ["flat package", "per plate", "per piece", "per piece", "flat package"][
    id
  ],
}));
const events = [
  "Wedding",
  "Engagement",
  "Reception",
  "Birthday",
  "Housewarming",
  "Baby shower",
  "Corporate event",
  "Other",
];
function defaults(cats, factor = 1) {
  return {
    events,
    languages: ["en", "te", "hi"],
    dates: [],
    currency: "₹",
    threshold: 1,
    rules: cats.map(({ id }) => {
      let base = [65000, 330, 2500, 100, 12000][id] || 5000;
      return {
        tax: factor === 1 ? 5 : 12,
        size: 300,
        small: [0.9, 1.15].map((n) => Math.round(n * base * factor)),
        large: [1, 1.3].map((n) => Math.round(n * base * factor)),
      };
    }),
  };
}
const cities = [
  [
    "Andhra Pradesh",
    "Vijayawada",
    "Pilot",
    [
      ["Benz Circle", "520010", 16.4962, 80.652],
      ["Patamata", "520010", 16.495, 80.668],
      ["Kanuru", "520007", 16.484, 80.691],
      ["Poranki", "521137", 16.475, 80.713],
    ],
  ],
  [
    "Telangana",
    "Hyderabad",
    "Pilot",
    [
      ["Jubilee Hills", "500033", 17.43, 78.41],
      ["Madhapur", "500081", 17.448, 78.39],
    ],
  ],
  [
    "Karnataka",
    "Bengaluru",
    "Pilot",
    [
      ["Indiranagar", "560038", 12.978, 77.64],
      ["Domlur", "560071", 12.96, 77.635],
    ],
  ],
  ["Tamil Nadu", "Chennai", "Not live", [["Adyar", "600020", 13.006, 80.25]]],
];
const sampleNames = [
  "Mallika Gardens",
  "Swarna Courtyard",
  "Vennela Mahal",
  "Lotus Pavilion",
  "Tulasi Kitchen",
  "Feast & Spice",
  "Jasmine Rentals",
  "Sunbeam Canopies",
  "Clear Spring",
  "River Drop",
  "Raaga Audio",
  "Echo Lights",
];
function sample(k, i, a) {
  let attrs = {
    name: sampleNames[i],
    area: a.name,
    lat: a.lat + 0.001,
    lon: a.lon + 0.001,
    limit: [500, 400, 700, 300, 1800, 2000, 20, 15, 500, 150, 2, 3][i],
    rate: [
      75000, 62000, 92000, 55000, 320, 380, 2400, 2800, 240, 70, 10500, 17000,
    ][i],
    deposit: [10000, 0, 3000, i === 9 ? 150 : 0, 2500][k],
    advance: k ? 0 : 15000,
    cutoff: k ? 1 : 7,
    extraName: k ? "" : "Flower backdrop",
    extraRate: k ? 0 : 4500,
    fee: [3500, 1000, 1200, 150, 500][k],
    km: i === 7 ? null : 50,
    radius: 35,
    minimum: [1, 100, 1, i === 8 ? 10 : 5, 1][k],
    details: [
      "40 car spaces · 2 rooms · Kitchen access · Ramp · Stage & lighting · Flower décor only · Music ends 10 pm IST",
      "Rice, dal, curry, sweet" +
        (i === 5 ? ", chicken for mixed menus" : "") +
        " · Serving staff included",
      "20 × 20 ft tents · Plastic chairs · Folding tables · 12 hours · Setup and teardown included",
      i === 8
        ? "24 × 500 ml sealed bottles · 7–9 am delivery"
        : "20 L sealed jar · 6–8 am delivery",
      (i === 10
        ? "2 speakers, 2 mics · No DJ or lights"
        : "4 speakers, 3 mics, DJ & lights") +
        " · 6 hours · Operator, setup and teardown included · 3 kW power",
    ][k],
    orders: 3,
    second: k === 2 ? 15 : i === 5 ? 510 : 0,
    third: 120,
    seats: 600,
    desks: 80,
    packGuests: i === 8 ? 24 : 10,
  };
  if (k === 0)
    Object.assign(attrs, {
      evening: attrs.rate + 5000,
      day: attrs.rate * 1.8,
      hour: 10000,
      overtime: 12500,
      setup: 2,
      cleanup: 1,
      ac: i % 2 ? 6000 : 1000,
      acUnit: i % 2 ? "per day" : "per hour",
      electric: ["Per unit", "Included", "Flat fee", "Generator"][i],
      energy: [10, 0, 1800, 3000][i],
      parking: 0,
      rooms: 1000,
      outside: 2500,
      policy: [
        "Outside allowed",
        "In-house only",
        "Veg only",
        "Outside allowed",
      ][i],
      included: i === 2 ? 100 : 0,
      incTables: 0,
      bundle: i === 3 ? [4] : [],
    });
  return Object.fromEntries(
    Object.keys(fields(k)).map((key) => [key, attrs[key]]),
  );
}
module.exports = { defaults, categories, cities, sample };
