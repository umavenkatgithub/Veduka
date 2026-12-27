import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { pbkdf2Sync } from "node:crypto";
import assert from "node:assert/strict";
import app from "./dist/server/index.js";
const db = new DatabaseSync(":memory:");
db.exec(readFileSync("drizzle/0000_booking.sql", "utf8"));
db.exec(readFileSync("drizzle/0001_vendor_leads.sql","utf8"));
db.exec(readFileSync("drizzle/0002_priest.sql","utf8"));
db.exec(readFileSync("drizzle/0003_throttle.sql","utf8"));
const env = {
  DEMO_DATA: "1",
  DISABLE_LIMITS: "1",
  SEED_VERIFIERS: JSON.stringify(
    Object.fromEntries(
      [
        "admin",
        ...Array.from({ length: 4 }, (_, i) => "city" + (i + 1)),
        ...Array.from({ length: 12 }, (_, i) => "partner" + (i + 1)),
        ...[2, 3].flatMap((c) =>
          [1, 6, 7, 9, 11].map((i) => "c" + c + "-partner" + i),
        ),
      ].map((u) => [
        u,
        pbkdf2Sync("test", "em-v1:" + u, 100000, 32, "sha256").toString("hex"),
      ]),
    ),
  ),
  DB: {
    prepare(sql) {
      const st = db.prepare(sql);
      let args = [];
      return {
        bind(...v) {
          args = v;
          return this;
        },
        first() {
          return st.get(...args);
        },
        all() {
          return { results: st.all(...args) };
        },
      };
    },
    batch(statements) {
      db.exec("begin");
      try {
        const results = statements.map((s) => s.all());
        db.exec("commit");
        return results;
      } catch (e) {
        db.exec("rollback");
        throw e;
      }
    },
  },
};
const day = (n) => new Date(Date.now() + 19800000 + n * 864e5).toISOString().slice(0, 10);
const url = "https://example.com/";
async function api(op, x = {}, cookie = "") {
  const r = await app.fetch(
    new Request(url + "api", {
      method: "POST",
      body: JSON.stringify({ op, ...x }),
      headers: { "x-event": "1", cookie },
    }),
    env,
  );
  let v = await r.json();
  if (!r.ok) throw Error(v.error);
  return op === "login" ? r.headers.get("set-cookie").split(";")[0] : v;
}
for (let path of ["", "staff", "register", "app.js", "filters.js", "hero.svg"])
  assert.equal((await app.fetch(new Request(url + path), env)).status, 200);
assert.equal((await api("config")).cities.length, 4);
let p = {
    date: day(120),
    slot: "Morning",
    guests: 350,
    event: "Wedding",
    budget: 250000,
    chairs: 350,
    tables: 20,
  },
  q = { city: 1, p, ids: [1, 5], kind: 0, page: 0 };
assert.equal((await api("search", q)).rows.length, 4);
assert.equal((await api("bands", q)).length, 16);
assert.equal((await api("plans", { ...q, kinds: [0, 1, 2, 3, 4] })).length, 3);
for(let kind=5;kind<15;kind++){const r=await api("search",{...q,kind,ids:[],p:{...p,event:"Kitty party",location:{lat:16.49,lon:80.66}}});assert.equal(r.rows.length,1);assert.ok(r.rows[0].quote.total>0)}
async function request() {
  let { signature } = await api("search", q);
  return api("request", {
    ...q,
    signature,
    phone: "0000000000",
    consent: true,
  });
}
let [c, d] = await Promise.all([request(), request()]);
let i = (await api("track", c)).items.find((v) => v.l.id === 1),
  j = (await api("track", d)).items.find((v) => v.l.id === 1);
let admin = await api("login", { u: "admin", password: "test" }),
  h = await api("login", { u: "partner1", password: "test" }),
  city = await api("login", { u: "city1", password: "test" });
assert.equal((await api("dashboard", {}, admin)).listings.length, 12);
assert.equal((await api("dashboard",{page:1},admin)).listings.length,12);
await assert.rejects(api("dashboard", { city: 2 }, city));
for (let { id } of [i, j])
  await api("status", { id, lid: 1, status: "Awaiting advance" }, h);
let race = await Promise.allSettled(
  [i, j].map(({ id }) =>
    api("status", { id, lid: 1, status: "Confirmed", verified: true }, h),
  ),
);
assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
let w = await api("wait", {
  city: 4,
  name: "example",
  contact: "0000000000",
  consent: true,
});
await api("unwait", w);
await api("cancel", { ...c, id: i.id });
assert.equal(
  (await api("track", c)).items.find((v) => v.l.id === 1).status,
  "Cancelled",
);
console.log("Worker tests passed");
const config=await api("config");
const nearest=new Function(readFileSync("web/filters.js","utf8")+";return nearestArea")();
assert.equal(nearest(16.475,80.713,config.cities).a.name,"Poranki");
assert.equal(nearest(17.448,78.39,config.cities).c.name,"Hyderabad");
assert.ok(nearest(28.6,77.2,config.cities).km>50);
const combo={...q,p:{...p,event:"Bhajana",date:day(133)},ids:[]};
for(const kind of [5,6,7,8]) combo.ids.push((await api("search",{...combo,kind})).rows[0].id);
const selection=await api("search",combo);
const ref=await api("request",{...combo,venue:"Test Garden",signature:selection.signature,phone:"0000000000",consent:true});
assert.equal((await api("track",ref)).items.length,4);
console.log("Location and combined booking passed")
const hall=db.prepare("select lat,lon from listings where id=1").get();
for(const km of [49.999,50.001]){
 const location={lat:hall.lat+km/6371*180/Math.PI,lon:hall.lon};
 const r=await api("search",{...q,ids:[],p:{...p,date:day(142),location,area:"Benz Circle"}});
 assert.equal(r.rows.some(l=>l.id===1),km<50);
}
const savedFetch=globalThis.fetch;
globalThis.fetch=async()=>Response.json({features:[{properties:{street:"Test Road"},geometry:{coordinates:[80.65,16.49]}}]});
assert.equal((await api("street",{lat:16.49,lon:80.65})).street,"Test Road");
assert.equal((await api("street",{lat:16.59,lon:80.65})).street,null);
globalThis.fetch=async()=>{throw Error("offline")};
assert.equal((await api("street",{lat:16.49,lon:80.65})).street,null);
globalThis.fetch=savedFetch;
console.log("GPS boundary and simulated street responses passed");
const directory=new Function("cats","data","view","kind","t","cat",readFileSync("web/filters.js","utf8")+";return [serviceGroups(),serviceChoices()]");
const [groups,emptyPlan]=directory(config.cats,{cart:[]},"home",0,String,String);
assert.equal(groups.length,5);
assert.deepEqual(groups.flatMap(g=>g.items.map(i=>i.id)).sort((a,b)=>a-b),config.cats.map(i=>i.id));
assert.ok(!emptyPlan.includes("checked"));
const [more,selectedPlan]=directory([...config.cats,{id:16,name:"Future service"}],{cart:[{kind:5}]},"results",8,String,String);
assert.equal(more.at(-1).items[0].id,16);
assert.equal(selectedPlan.match(/checked/g).length,2);
console.log("Service grouping and plan selection passed");
for(const cookie of ["",city,h])await assert.rejects(api("vendorLeads",{},cookie));
const leads=await api("vendorLeads",{},admin);
assert.equal(leads.length,0);
db.exec("insert into vendor_leads(id,info) values (1,'{}')");
await api("reviewLead",{id:1,stage:"Reviewing",note:"test"},admin);
assert.equal((await api("vendorLeads",{},admin))[0].note,"test");
console.log("Lead totals, access restrictions and review updates passed");
const priestQ={...q,p:{...p,date:day(164)},kind:15,ids:[]};
const [priest]=(await api("search",priestQ)).rows;
assert.equal(priest.rate,7500);
assert.equal(priest.phone,undefined);
const application={city:1,kind:15,phone:"0000000000",gst:"",photo:"",consent:true,data:{...priest,name:"Test applicant"},referral:"PR-"+priest.id};
await assert.rejects(api("register",{...application,referral:"PR-1"}));
const submitted=await api("register",application);
assert.equal((await api("dashboard",{},admin)).listings.find(l=>l.id===submitted.id).priestRef,application.referral);
await api("withdraw",{key:submitted.key});
priestQ.ids=[priest.id];
const booking=await api("request",{...priestQ,signature:(await api("search",priestQ)).signature,venue:"Test Venue",phone:"0000000000",consent:true});
const item=(await api("track",booking)).items[0];
await api("status",{id:item.id,lid:priest.id,status:"Confirmed",verified:true},await api("login",{u:"partner11",password:"test"}));
for(const slot of ["Morning","Full day","Evening"]){
 const [puja]=(await api("search",{...priestQ,ids:[],p:{...priestQ.p,event:"Puja",slot}})).rows;
 assert.equal(puja.rate,2100);
 assert.equal(puja.left[0],slot==="Evening"?1:0);
}
console.log("Priest registration, referral, private contact, rates and shared calendar passed");
{
  const base = { ...q, ids: [], kind: 1 };
  const totals = async (sort) =>
    (await api("search", { ...base, p: { ...p, sort } })).rows.map((l) => l.quote.total);
  const low = await totals("low"), high = await totals("high");
  assert.deepEqual(low, [...low].sort((a, b) => a - b));
  assert.deepEqual(high, [...high].sort((a, b) => b - a));
  await assert.rejects(api("search", { ...base, p: { ...p, date: "2020-01-01" } }));
  console.log("Price sorting and past-date rejection passed");
}
{
  const [pr] = (await api("search", { ...q, ids: [], kind: 15, p: { ...p, date: day(164) } })).rows;
  assert.equal(pr.contactVia, "Call or WhatsApp");
  const app = { city: 1, kind: 15, phone: "0000000000", gst: "", photo: "", consent: true, data: { ...pr } };
  await assert.rejects(api("register", { ...app, data: { ...pr, experience: 81 } }));
  await assert.rejects(api("register", { ...app, data: { ...pr, contactVia: "Telegram" } }));
  const ok = await api("register", app);
  await api("withdraw", { key: ok.key });
  console.log("Priest experience and contact preference passed");
}
