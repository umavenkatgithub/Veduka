const json = JSON.stringify,
  parse = JSON.parse,
  encoder = new TextEncoder(),
  hex = (bytes) =>
    Array.from(new Uint8Array(bytes), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join(""),
  token = (n = 20) => hex(crypto.getRandomValues(new Uint8Array(n))),
  hash = async (v) =>
    hex(await crypto.subtle.digest("SHA-256", encoder.encode(v))),
  limits = { register: [5, 3600], request: [10, 3600], wait: [5, 3600], visit: [60, 3600], login: [30, 900] };
async function throttle(db, key, [max, seconds]) {
  const t = Date.now();
  const row = await db.prepare("insert into throttle values(?,1,?) on conflict(k) do update set n=case when reset<=? then 1 else n+1 end, reset=case when reset<=? then excluded.reset else reset end returning n").bind(await hash(key), t + seconds * 1000, t, t).first();
  if (row.n > max) check(false, "Too many attempts. Try again later.");
}
async function pass(password, u) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return hex(
    await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        hash: "SHA-256",
        iterations: 100000,
        salt: encoder.encode("em-v1:" + u),
      },
      key,
      256,
    ),
  );
}
function same(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return !diff;
}
async function initialise(db, env) {
  let passwords = parse(env.SEED_VERIFIERS || "{}");
  if (!passwords.admin) throw Error("Missing bootstrap secret");
  const commands = [];
  function add(s, ...params) {
    commands.push(db.prepare(s).bind(...params));
  }
  function account(u, role, city) {
    add(
      "insert into users(u,p,role,city) values(?,?,?,?)",
      u,
      passwords[u],
      role,
      city,
    );
  }
  add("insert into revision values(?,?)", 1, 1);
  account("admin", "super", 0);
  for (let c of seed.categories)
    add("insert into categories values(?,?,?)", c.id, c.name, c.unit);
  let id = 0;
  for (let [i, [state, name, status, rows]] of seed.cities.entries()) {
    let city = i + 1,
      areas = rows.map(([name, pin, lat, lon]) => ({ name, pin, lat, lon })),
      settings = seed.defaults(seed.categories, [1, 1.4, 0.88, 1][i]);
    if (!i) settings.dates = ["2027-05-19", "2027-06-20"];
    add(
      "insert into cities values(?,?,?,?,?,?)",
      city,
      state,
      name,
      status,
      json(areas),
      json(settings),
    );
    account("city" + city, "city", city);
    add("insert into assignments values(?,?)", "city" + city, city);
    if (status === "Not live" || env.DEMO_DATA !== "1") continue;
    for (let n of i
      ? [0, 5, 6, 8, 10]
      : Array.from({ length: 12 }, (_, i) => i)) {
      let k = Math.max(0, Math.floor(n / 2) - 1),
        a = areas[n % areas.length],
        data = seed.sample(k, n, a),
        u = (i ? "c" + city + "-" : "") + "partner" + (n + 1);
      account(u, "provider", city);
      add(
        "insert into listings(id,city,kind,u,data,phone,gst,photo,verified,consent,resource) values(?,?,?,?,?,?,?,?,?,?,?)",
        ++id,
        city,
        k,
        u,
        json(data),
        "00000" + String(city * 100 + n).padStart(5, "0"),
        "",
        "",
        "2026-12-01",
        "2026-12-01",
        k ? u + "#" + k : token(),
      );
    }
  }
  try {
    await db.batch(commands);
  } catch (e) {
    if (!(await db.prepare("select rev from revision where id=1").first()))
      throw e;
  }
}

// One atomic upgrade for both new and existing pilots.
async function expandServices(db, env) {
  const packages = [
    ["Decoration","Marigold Studio",18000,"Floral entrance, stage backdrop and teardown"],
    ["Live singers","Evening Voices",12000,"Two singers for 90 minutes · Sound hired separately"],
    ["Program management","Gather Events",15000,"Run sheet, vendor coordination and two on-site managers for 6 hours"],
    ["Bhajana groups","Bhakti Circle",7500,"Four devotional singers with harmonium and percussion · 90 minutes"],
    ["Kitty party hosts","Chai Club",4500,"Two hours of hosting, tambola and group games · Prizes excluded"],
    ["Photography","Candid Garden",16000,"One photographer for 4 hours · 100 edited digital photos"],
    ["DJ & lighting","Glow Nights",13500,"DJ, speakers and dance lights for 3 hours"],
    ["Anchors & MCs","Stage Stories",6000,"Bilingual host for 3 hours including introductions and games"],
    ["Dance groups","Lotus Steps",10000,"Four dancers · Three choreographed performances"],
    ["Mehendi artists","Henna Leaf",5000,"Two artists for 2 hours · Simple guest designs"]
  ];
  const [types, regions, rev] = await db.batch(["select * from categories order by id","select * from cities","select rev from revision where id=1"].map(sql=>db.prepare(sql)));
  let cats=types.results, statements=[db.prepare("insert into revision values(2,1)")], additions=[];
  for(const [name,business,rate,details] of packages){
    if(cats.some(c=>c.name.toLowerCase()===name.toLowerCase())) continue;
    const id=cats.length;
    cats.push({name,id,unit:"flat package"});
    statements.push(db.prepare("insert into categories values(?,?,'flat package')").bind(id,name));
    additions.push({id,business,rate,details});
  }
  for(const c of regions.results){
    const s=parse(c.settings), areas=parse(c.areas);
    s.events=[...new Set([...s.events,"Kitty party","Bhajana","Sangeet","Anniversary","Get-together","Cultural program","Naming ceremony"])];
    for(const {id,business,rate,details} of additions){
      s.rules.push({tax:5,size:300,small:[rate,rate*1.2],large:[rate,rate*1.3]});
      if(env.DEMO_DATA!=="1" || c.status!=="Pilot" || !seed.cities.some(row=>row[1]===c.name)) continue;
      const a=areas[id%areas.length], u=(c.id===1?"":"c"+c.id+"-")+"partner11";
      const data={name:business,area:a.name,lat:a.lat,lon:a.lon,details,rate,limit:1,radius:50,km:20,fee:500,minimum:1,deposit:0,advance:0,cutoff:2,extraName:"",extraRate:0};
      statements.push(db.prepare("insert into listings(city,kind,u,data,phone,gst,photo,verified,consent,resource) values(?,?,?,?,'0000000000','','','2026-12-13','2026-12-13',?)").bind(c.id,id,u,json(data),u+"#"+id));
    }
    statements.push(db.prepare("update cities set settings=? where id=?").bind(json(s),c.id));
  }
  statements.push(db.prepare("update revision set rev=case when rev=? then rev+1 else -1 end where id=1").bind(rev.results[0].rev));
  try { await db.batch(statements); } catch(e) {
    if(!await db.prepare("select rev from revision where id=2").first()) throw e;
  }
}

async function priestSetup(db, env){
  const [types,regions,revision]=await db.batch(["select * from categories order by id","select * from cities","select rev from revision where id=1"].map(sql=>db.prepare(sql)));
  const existing=types.results.find(c=>c.name==="Priests");
  const k=existing?.id??types.results.length;
  const batch=[db.prepare("insert into revision values(3,1)")];
  if(!existing)batch.push(db.prepare("insert into categories values(?,'Priests','flat package')").bind(k));
  for(const c of regions.results){
    const settings=parse(c.settings);
    settings.rules[k]??={tax:0,size:300,small:[3000,6000],large:[5000,9000]};
    settings.events=[...new Set([...settings.events,"Puja","Satyanarayana Vratam","Homam"])];
    batch.push(db.prepare("update cities set settings=? where id=?").bind(json(settings),c.id));
    if(env.DEMO_DATA!=="1"||existing||c.status!=="Pilot"||!seed.cities.some(row=>row[1]===c.name))continue;
    const u=(c.id===1?"":"c"+c.id+"-")+"partner11",a=parse(c.areas)[0];
    for(const [ceremony,rate,duration] of [["Wedding",7500,180],["Housewarming",3500,90],["Puja",2100,60]]){
      const d={name:"Sample priest · "+ceremony,ceremony,spoken:"Telugu, Sanskrit",experience:12,contactVia:"Call or WhatsApp",duration,area:a.name,lat:a.lat,lon:a.lon,details:"Ritual guidance and chanting. Family supplies puja materials.",rate,limit:1,radius:50,km:10,fee:0,minimum:1,deposit:0,advance:0,cutoff:2,extraName:"Puja materials",extraRate:850};
      batch.push(db.prepare("insert into listings(city,kind,u,data,phone,gst,photo,verified,consent,resource) values(?,?,?,?,'0000000000','','','2026-12-13','2026-12-13',?)").bind(c.id,k,u,json(d),u+"#"+k));
    }
  }
  batch.push(db.prepare("update revision set rev=case when rev=? then rev+1 else -1 end where id=1").bind(revision.results[0].rev));
  try{await db.batch(batch)}catch(e){if(!await db.prepare("select rev from revision where id=3").first())throw e}
}
