const now = () =>
    new Date(Date.now() + 19800000)
      .toISOString()
      .slice(0, 19)
      .replace("T", " "),
  today = () => now().slice(0, 10),
  num = (x, min = 0, max = 10000000) =>
    Number.isSafeInteger(x) && x >= min && x <= max,
  str = (s, max = 100) => typeof s === "string" && s.trim() && s.length <= max,
  point = (x, y) =>
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    x >= 6 &&
    x <= 38 &&
    y >= 67 &&
    y <= 98,
  phone = (s) => typeof s === "string" && /^\d{10}$/.test(s),
  date = (d) =>
    typeof d === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(d) &&
    new Date(d).toISOString().startsWith(d),
  source = (s) =>
    typeof s === "string" && /^[\w-]{1,60}$/.test(s) ? s : "direct";
function check(v, m = "Check your details") {
  if (!v) {
    let e = Error(m);
    e.safe = true;
    throw e;
  }
}
const base = `select l.id,l.city,l.kind,l.data,l.verified,l.resource,l.revision,length(l.photo)>0 hasPhoto from listings l join users u on l.u=u.u where l.verified!='' and u.active=1 and l.city=?`;
// Read the catalogue and reservations from one database snapshot. The
// conditional revision update makes every write batch reject stale reads.
async function handle(x, sid, res, env) {
  const db = env.DB;
  let marketOps = ["search", "plans", "bands", "request"],
    search = marketOps.includes(x.op);
  const prepare = (s, ...p) =>
    p.length ? db.prepare(s).bind(...p) : db.prepare(s);
  const first = await prepare("select rev from revision where id=1").first();
  if (!first) await initialise(db, env);
  if (!await prepare("select rev from revision where id=2").first()) await expandServices(db, env);
  if(!await prepare("select rev from revision where id=3").first())await priestSetup(db, env);
  for (let attempt = 0; attempt < 3; attempt++) {
    let pending = [];
    const [version, regions, types, offers, slotsUsed] = await db.batch([
      prepare("select rev from revision where id=1"),
      prepare("select * from cities order by id"),
      prepare("select * from categories order by id"),
      ...(search
        ? [
            prepare(base, x.city),
            prepare(
              "select resource,slot,a,b,c,orders,venue from items where date=? and status in ('Blocked','Confirmed')",
              x.p.date,
            ),
          ]
        : []),
    ]);
    const market = offers?.results || [],
      reservations = slotsUsed?.results || [];
    const categories = () => types.results,
      catalog = () =>
        regions.results.map(({ id, state, name, status }) => ({
          id,
          state,
          name,
          status,
        }));
    const one = async (s, ...p) => prepare(s, ...p).first();
    const all = async (s, ...p) => (await prepare(s, ...p).all()).results;
    function run(s, ...p) {
      let id;
      if (/^insert into (items|cities|listings)\(/.test(s)) {
        id = Number.parseInt(token(6), 16);
        p.unshift(id);
        s = s.replace("(", "(id,").replace("values(", "values(?,");
      }
      pending.push(prepare(s, ...p));
      return { lastInsertRowid: id };
    }
    async function create(u, role, city) {
      check(
        typeof u === "string" &&
          /^[a-z0-9_-]{3,32}$/.test(u) &&
          !(await one("select 1 from users where u=?", u)),
        "Choose another username",
      );
      let password = token();
      run(
        "insert into users(u,p,role,city) values(?,?,?,?)",
        u,
        await pass(password, u),
        role,
        city,
      );
      if (role === "city") run("insert into assignments values(?,?)", u, city);
      return { u, password };
    }
    function addListing(
      city,
      k,
      u,
      data,
      tel,
      gst = "",
      photo = "",
      verified = "",
    ) {
      let resource = k ? u + "#" + k : token();
      let id = run(
        "insert into listings(city,kind,u,data,phone,gst,photo,verified,consent,resource) values(?,?,?,?,?,?,?,?,?,?)",
        city,
        k,
        u,
        json(data),
        tel,
        gst,
        photo,
        verified,
        now(),
        resource,
      ).lastInsertRowid;
      return id;
    }
    function getCity(id) {
      let r = regions.results.find((c) => c.id === id);
      check(r, "Unknown city");
      return {
        ...r,
        country: "India",
        areas: parse(r.areas),
        settings: parse(r.settings),
      };
    }
    function citySettings(settings, areas, cats) {
      check(
        Array.isArray(areas) &&
          areas.length &&
          new Set(areas.map((a) => a.name)).size === areas.length &&
          areas.every(
            (a) =>
              str(a.name) &&
              typeof a.pin === "string" &&
              /^\d{6}$/.test(a.pin) &&
              point(a.lat, a.lon),
          ),
        "Check locality names, pincodes and coordinates",
      );
      let { languages, events, dates, currency, rules, threshold } = settings;
      check(
        [languages, events, dates, rules].every(Array.isArray) &&
          languages.includes("en") &&
          languages.every((a) => Object.hasOwn(languagesData, a)) &&
          events.length &&
          events.every((v) => str(v)) &&
          dates.every(date) &&
          ["₹", "INR"].includes(currency) &&
          num(threshold, 1, 1000),
        "Check regional settings",
      );
      check(
        cats.every(({ id }) => {
          let r = rules[id];
          return (
            r &&
            num(r.size, 1) &&
            Number.isFinite(r.tax) &&
            r.tax >= 0 &&
            r.tax <= 100 &&
            [r.small, r.large].every(
              (a) => a.length === 2 && a.every((n) => num(n, 1)) && a[0] < a[1],
            )
          );
        }),
        "Check taxes and tier limits",
      );
      return { languages, events, dates, currency, rules, threshold };
    }
    function validate(data, cat, city) {
      check(cat, "Unknown category");
      let d = {};
      for (let [key, [label, type]] of Object.entries(
        fields(cat.id, cat.unit,cat.name,city.settings.events),
      )) {
        let v = data[key];
        check(
          Array.isArray(type)
            ? type.includes(v)
            : type === "multi"
              ? Array.isArray(v) && v.every((n) => num(n, 1) && categories()[n])
              : type === "areas"
                ? city.areas.some((a) => a.name === v)
                : type === "coord"
                  ? point(data.lat, data.lon)
                  : type === "optional"
                    ? typeof v === "string" && v.length <= 100
                    : type === "textarea"
                      ? str(v, 1500)
                      : type === "text"
                        ? str(v)
                        : (type === "nullable" && v === null) ||
                          num(v, type === "positive" ? 1 : 0),
          "Check " + label,
        );
        d[key] = v;
      }
      check(
        (!d.extraRate || str(d.extraName)) &&
          (!d.orders || d.orders <= 3) &&
          d.cutoff <= 365 &&
          (!d.minimum || d.minimum <= d.limit),
        "Check minimum, cutoff, extra or order limit",
      );
      check(
        !/\d(?:[+\s().-]*\d){9}/.test(
          [d.name, d.details, d.extraName,d.spoken||""].join(" "),
        ),
        "Remove phone numbers from public details",
      );
      if(cat.name==="Priests")check(d.limit===1 && d.minimum===1 && d.duration<=1440 && d.experience<=80,"One priest per slot, up to 1440 minutes and 80 years of experience");
      return d;
    }
    function photoInput(v) {
      check(
        typeof v === "string" &&
          (!v ||
            (v.length < 450000 &&
              /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(v))),
        "Choose a smaller JPEG photo",
      );
      return v;
    }
    function remaining(l, p, venue) {
      let rows = (l.history || reservations).filter(
        (r) => r.resource === l.resource,
      );
      let relevant = slots
        .slice(0, 2)
        .filter((s) => s === p.slot || p.slot === slots[2])
        .map((s) => rows.filter((r) => r.slot === s || r.slot === slots[2]));
      let left = ["a", "b", "c", "orders"].map(
        (f, i) =>
          [l.kind ? l.limit : 1, l.seats || 0, l.desks || 0, l.orders || 0][i] -
          Math.max(...relevant.map((rs) => rs.reduce((n, r) => n + r[f], 0))),
      );
      return {
        left,
        dup:
          !!venue && relevant.some((rs) => rs.some((r) => r.venue === venue)),
      };
    }
    function lookup(id, city) {
      let r = market.find((l) => l.city === city && l.id === id);
      check(r, "Listing unavailable. Refresh your search.");
      return r;
    }
    function normalize(input, city, cats) {
      let p = {
        area: "",
        non: 0,
        over: 0,
        power: 100,
        hours: 6,
        choices: {},
        ...input,
      };
      check(city.status !== "Not live", "Not live here yet");
      check(
        date(p.date) &&
          p.date >= today() &&
          slots.includes(p.slot) &&
          city.settings.events.includes(p.event) &&
          num(p.guests, 1) &&
          num(p.budget, 1, 1e10) &&
          (!p.area || city.areas.some((a) => a.name === p.area)),
      );
      check(
        [p.non, p.over, p.power, p.chairs, p.tables].every((n) => num(n)) &&
          num(p.hours, 1, 24) &&
          num(p.veg ?? p.guests - p.non, 1),
      );
      if (p.location)
        check(point(p.location.lat, p.location.lon), "Check venue coordinates");
      let location = p.location
        ? { name: "Custom venue", lat: p.location.lat, lon: p.location.lon }
        : null;
      let ranges = {};
      for (const [key, range] of Object.entries(p.ranges || {})) {
        check(
          /^\d+$/.test(key) &&
            cats[key] &&
            Array.isArray(range) &&
            range.length === 2 &&
            num(range[0], 0, 1e12) &&
            num(range[1], range[0], 1e12),
          "Check service budget limits",
        );
        ranges[key] = range;
      }
      let choices = {};
      for (let [key, v] of Object.entries(p.choices)) {
        check(/^\d+$/.test(key) && num(v.qty ?? 1, 1));
        choices[key] = { qty: v.qty ?? undefined, extra: !!v.extra };
      }
      return {
        ranges,
        location,
        event: p.event,
        date: p.date,
        slot: p.slot,
        guests: p.guests,
        budget: p.budget,
        area: p.area || "",
        non: p.non,
        veg: p.veg ?? p.guests - p.non,
        over: p.over,
        power: p.power,
        hours: p.hours,
        ac: !!p.ac,
        hourly: !!p.hourly,
        sort: ["low", "high"].includes(p.sort) ? p.sort : "near",
        chairs: p.chairs,
        tables: p.tables,
        choices,
      };
    }
    function context(city, cats, p, rows) {
      let h = rows.find((r) => r.kind === 0),
        hall = h && parse(h.data),
        food = rows.some((r) => r.kind === 1),
        centre =
          p.location ||
          city.areas.find((a) => a.name === p.area) ||
          city.areas[0],
        origin =
          hall && preciseKm(centre.lat, centre.lon, hall.lat, hall.lon) <= 50
            ? hall
            : centre;
      // The hall itself must be within the family's search circle, even when selected.
      function listing(r, withStock = true) {
        let l = {
          ...parse(r.data),
          id: r.id,
          kind: r.kind,
          unit: cats[r.kind].unit,
          verified: r.verified,
          hasPhoto: r.hasPhoto,
          revision: r.revision,
          city: city.name,
        };
        if(cats[l.kind].name==="Priests" && l.ceremony!==p.event && l.ceremony!=="Other")return null;
        l.pin = city.areas.find((a) => a.name === l.area)?.pin;
        let basePoint = l.kind ? origin : centre;
        let raw = preciseKm(basePoint.lat, basePoint.lon, l.lat, l.lon);
        if (
          raw > 50 ||
          (l.kind &&
            (raw > l.radius ||
              preciseKm(centre.lat, centre.lon, l.lat, l.lon) > 50))
        )
          return null;
        l.kmAway = distance(basePoint.lat, basePoint.lon, l.lat, l.lon);
        let { left, dup } = withStock
          ? remaining(
              { ...l, resource: r.resource },
              p,
              h ? "hall-" + h.id : "",
            )
          : { left: [], dup: false };
        l.left = left;
        l.quote = price(
          l,
          p,
          hall,
          food,
          left,
          dup,
          city.settings.rules[r.kind],
        );
        let range = p.ranges[l.kind];
        if (
          range &&
          (l.quote.unknown ||
            l.quote.total < range[0] ||
            l.quote.total > range[1])
        ) {
          l.quote.filtered = true;
          l.quote.error = l.quote.error || "Outside service budget";
        }
        return l;
      }
      function candidates(k, page, size, byPrice = false) {
        const rows = market
          .filter((r) => r.kind === k && listing(r, false))
          .map((r) => {
            let l = listing(r, !byPrice);
            return {
              r,
              dist: l.kmAway,
              rate: l.rate,
              error: !!l.quote.error,
              total: l.quote.unknown ? null : l.quote.total,
            };
          });
        // Price sorts put unavailable and unpriced offers last so the first
        // cards are always ones the family can actually book.
        const priced = !byPrice && p.sort !== "near";
        const dir = p.sort === "high" ? -1 : 1;
        rows.sort((a, b) =>
          byPrice
            ? a.rate - b.rate
            : priced
              ? Number(a.error) - Number(b.error) ||
                Number(a.total === null) - Number(b.total === null) ||
                dir * ((a.total ?? 0) - (b.total ?? 0)) ||
                a.dist - b.dist
              : (k ? 0 : Number(a.error) - Number(b.error)) ||
                a.dist - b.dist ||
                a.rate - b.rate,
        );
        return (size ? rows.slice(page * size, (page + 1) * size) : rows).map(
          (v) => v.r,
        );
      }
      let cart = rows.map((r) => listing(r)).filter(Boolean);
      // Filter calculated quotes before pagination. Stock and calendar lookups
      // are only needed for the visible page.
      function matches(k, page) {
        if (!p.ranges[k]) {
          let group = candidates(k, page, 6);
          return {
            rows: group.map((r) => listing(r)),
            more: group.length === 6 && !!candidates(k, page + 1, 6).length,
          };
        }
        let rows = [],
          skip = page * 6;
        for (let r of candidates(k, 0, 0)) {
          if (listing(r, false).quote.filtered) continue;
          if (skip) {
            skip--;
            continue;
          }
          if (rows.length === 6) return { rows, more: true };
          rows.push(listing(r));
        }
        return { rows, more: false };
      }
      function band(k) {
        let low = null,
          high = null,
          unknown = 0;
        for (let r of candidates(k, 0, 0, true)) {
          let q = listing(r, false).quote;
          if (q.unknown) {
            unknown++;
            continue;
          }
          low = low === null ? q.total : Math.min(low, q.total);
          high = high === null ? q.total : Math.max(high, q.total);
        }
        return { low, high, unknown };
      }
      return {
        listing,
        matches,
        band,
        candidates,
        cart,
        origin: origin.area || origin.name,
        signature: json(cart.map((l) => [l.id, l.revision, l.quote])),
      };
    }

    function plans(c, cats, p, kinds) {
      check(
        Array.isArray(kinds) &&
          kinds.length &&
          kinds.every((k) => num(k) && cats[k]),
      );
      return tiers.map((tier) => {
        let rows = [],
          selected = [],
          spent = 0,
          missing = [],
          included = [];
        for (let k of [...new Set(kinds)].sort((a, b) => a - b)) {
          let ctx = context(c, cats, p, rows),
            best,
            lowest = Infinity;
          if (selected.find((l) => !l.kind)?.bundle.includes(k)) {
            included.push(k);
            continue;
          }
          for (let r of ctx.candidates(k, 0, 0, true)) {
            let l = ctx.listing(r),
              q = l.quote;
            if (q.tier !== tier || q.unknown || q.error) continue;
            let cost = spent + q.total;
            if (k === 1 && rows[0]?.kind === 0) {
              const updated = context(c, cats, p, [...rows, r]).cart[0].quote;
              if (updated.error) continue;
              cost += updated.total - selected[0].quote.total;
            }
            if (cost <= p.budget && cost < lowest) {
              best = r;
              lowest = cost;
            }
          }
          if (!best) {
            missing.push(k);
            continue;
          }
          rows.push(best);
          spent = lowest;
          selected = context(c, cats, p, rows).cart;
        }
        return {
          tier,
          selected,
          spent,
          missing,
          included,
          deposit: selected.reduce((s, l) => s + l.quote.deposit, 0),
        };
      });
    }
    function audit(id, u, s) {
      run("insert into history(id,actor,status) values(?,?,?)", id, u, s);
    }
    function change(id, u, s) {
      run("update items set status=? where id=?", s, id);
      audit(id, u, s);
    }
    function insert(ref, l, venue, p, stock, snapshot, u) {
      let id = run(
        "insert into items(ref,lid,resource,venue,date,slot,a,b,c,orders,status,snapshot) values(?,?,?,?,?,?,?,?,?,?,'Requested',?)",
        ref,
        l.id,
        l.resource,
        venue,
        p.date,
        p.slot,
        ...stock,
        json(snapshot),
      ).lastInsertRowid;
      change(id, u, ref ? "Requested" : "Blocked");
    }
    async function auth(x) {
      let e = await one(
        "select * from events where ref=? and key=?",
        x.ref,
        await hash(x.key),
      );
      check(e, "Check event reference and private code");
      return e;
    }
    const canCancel = (r) =>
      !["Cancelled", "Declined"].includes(r.status) &&
      Date.parse(r.date) - Date.parse(today()) >=
        parse(r.snapshot).cutoff * 86400000;
    async function api(x, sid, res) {
      let { op, id } = x,
        cats = categories(),
        user = await one(
          "select u,role,city from sessions join users using(u) where active=1 and id=? and expires>?",
          await hash(sid),
          Date.now(),
        ),
        u = user?.u,
        root = user?.role === "super",
        admin = root || user?.role === "city";
      if(op==="street"){
        check(point(x.lat,x.lon),"Check coordinates");
        try{
          const query=new URLSearchParams({lat:x.lat.toFixed(5),lon:x.lon.toFixed(5),limit:"5",lang:"en"});
          const response=await fetch("https://photon.komoot.io/reverse?"+query,{
            headers:{Accept:"application/json","User-Agent":"Veduka/1.0"},
            signal:AbortSignal.timeout(6000)
          });
          if(response.ok){
            const {features}=await response.json();
            for(const f of features){
              const props=f.properties || {};
              const name=props.street || (props.osm_key==="highway" && props.name);
              const [lon,lat]=f.geometry?.coordinates || [];
              if(str(name,120) && point(lat,lon) && preciseKm(x.lat,x.lon,lat,lon)<=0.15)
                return {street:name};
            }
          }
        }catch{}
        return {street:null};
      }
      if (op === "config")
        return {
          cities: catalog().map(c=>({...c,areas:getCity(c.id).areas})),
          city: getCity(x.city || catalog()[0].id),
          cats,
          languages: languagesData,
        };
      if (op === "visit") {
        getCity(x.city);
        await db.batch([prepare("insert into visits values(?,?)", x.city, source(x.source))]);
        return true;
      }
      if (op === "wait") {
        check(
          getCity(x.city).status === "Not live" &&
            x.consent === true &&
            str(x.name) &&
            str(x.contact) &&
            (phone(x.contact) || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x.contact)),
        );
        let key = token();
        run(
          "insert into waits(city,name,contact,key,consent) values(?,?,?,?,?)",
          x.city,
          x.name,
          x.contact,
          await hash(key),
          now(),
        );
        return { key };
      }
      if (op === "unwait") {
        check(
          await one("select 1 from waits where key=?", await hash(x.key)),
          "Check private code",
        );
        run("delete from waits where key=?", await hash(x.key));
        return true;
      }
      if (op === "register") {
        let c = getCity(x.city);
        check(
          x.consent === true &&
            phone(x.phone) &&
            typeof x.gst === "string" &&
            x.gst.length < 50 &&
            num(x.kind),
        );
        let data = validate(x.data, cats[x.kind], c),
          key = token();
        let id = addListing(
          c.id,
          x.kind,
          null,
          data,
          x.phone,
          x.gst,
          photoInput(x.photo),
        );
        run(
          "update listings set resource=? where id=?",
          "application-" + (await hash(key)),
          id,
        );
        if(x.referral){
          const ref=Number(String(x.referral).slice(3));
          check(cats[x.kind].name==="Priests" && /^PR-[1-9]\d{0,14}$/.test(x.referral) &&
            await one("select l.id from listings l join users u on l.u=u.u where l.id=? and l.kind=? and l.verified!='' and u.active=1",ref,x.kind),"Check the referring priest code");
          run("update listings set priest_ref=? where id=?",ref,id);
        }
        return { key, id };
      }
      if (op === "withdraw") {
        let resource = "application-" + (await hash(x.key));
        check(
          await one(
            "select 1 from listings where u is null and resource=?",
            resource,
          ),
          "Check the pending application code",
        );
        run("delete from listings where u is null and resource=?", resource);
        return true;
      }
      if (op === "photo") {
        let row = await one(
          "select l.photo from listings l join users u using(u) join cities c on l.city=c.id where l.id=? and u.active and l.verified!=? and c.status!=?",
          id,
          "",
          "Not live",
        );
        return row?.photo || "";
      }
      if (["search", "request", "plans", "bands"].includes(op)) {
        let city = getCity(x.city),
          p = normalize(x.p, city, cats);
        if (op === "plans") return plans(city, cats, p, x.kinds);
        check(
          Array.isArray(x.ids) &&
            x.ids.length <= cats.length &&
            x.ids.every((i) => num(i, 1)),
        );
        let rows = x.ids.map((n) => lookup(n, city.id));
        check(new Set(rows.map((r) => r.kind)).size === rows.length);
        let ctx = context(city, cats, p, rows);
        if (op !== "request" && ctx.cart.length !== rows.length) {
          // Removing a distant supplier can change the hall's outside-food fee.
          ctx = context(
            city,
            cats,
            p,
            rows.filter((r) => ctx.cart.some((l) => l.id === r.id)),
          );
        }
        let { cart, origin, signature } = ctx;
        if (op === "bands") return cats.map((k) => ctx.band(k.id));
        if (op === "search") {
          check(num(x.kind) && cats[x.kind] && num(x.page));
          let compare = x.compare || [];
          check(Array.isArray(compare) && compare.length <= 3);
          return {
            cart,
            origin,
            signature: await hash(signature),
            ...ctx.matches(x.kind, x.page),
            band: ctx.band(x.kind),
            compare: compare
              .map((n) => ctx.listing(lookup(n, city.id)))
              .filter((l) => l && l.kind === x.kind && !l.quote.filtered),
          };
        }
        check(
          cart.length === rows.length,
          "Outside the 50 km search area or service radius",
        );
        check(
          x.consent === true && phone(x.phone) && rows.length,
          "Consent and a mobile number are required",
        );
        check(
          x.signature === (await hash(signature)),
          "Quote changed. Review again.",
        );
        for (let l of cart) check(!l.quote.error, l.quote.error);
        let hall = cart.find((l) => !l.kind),
          venue = hall ? "hall-" + hall.id : "";
        if (!hall) {
          check(
            str(x.venue) &&
              x.venue.trim().length >= 3 &&
              !/\d{10}/.test(x.venue),
            "Enter your venue name without contact details",
          );
          const normalized = x.venue
            .normalize("NFKC")
            .toLowerCase()
            .replace(/[^\p{L}\p{M}\d]/gu, "");
          check(normalized.length >= 2, "Enter a venue name");
          let site = await one(
            "select id from listings where city=? and kind=0 and lower(trim(json_extract(data,'$.name')))=lower(trim(?))",
            city.id,
            x.venue,
          );
          venue = site
            ? "hall-" + site.id
            : "site-" + (await hash(city.id + "-" + normalized));
        }
        let ref = "EM-" + token(5).toUpperCase(),
          key = token();
        let plan = {
          event: p.event,
          date: p.date,
          slot: p.slot,
          area: origin,
          venue: hall?.name || x.venue,
          guests: p.guests,
          city: city.name,
        };
        run(
          "insert into events values(?,?,?,?,?,?,?)",
          ref,
          await hash(key),
          city.id,
          source(x.source),
          x.phone,
          json(plan),
          now(),
        );
        cart.forEach((l, i) =>
          insert(ref, rows[i], venue, p, l.quote.stock, l, "customer"),
        );
        return { ref, key };
      }
      if (["track", "cancel", "erase"].includes(op)) {
        let e = await auth(x);
        if (op === "erase") {
          run(
            "update events set phone='',plan=json_set(plan,'$.venue','Removed') where ref=?",
            e.ref,
          );
          for (let r of await all("select id from items where ref=?", e.ref))
            audit(r.id, "customer", "Contact erased");
          return true;
        }
        if (op === "cancel") {
          let r = await one(
            "select * from items where id=? and ref=?",
            id,
            e.ref,
          );
          check(r && canCancel(r), "Cancellation unavailable");
          change(id, "customer", "Cancelled");
          return true;
        }
        return {
          p: parse(e.plan),
          erased: !e.phone,
          items: (
            await all(
              "select i.id,i.snapshot,i.date,i.status,l.phone from items i join listings l on l.id=i.lid where i.ref=?",
              e.ref,
            )
          ).map((r) => ({
            id: r.id,
            l: parse(r.snapshot),
            status: r.status,
            phone: r.phone,
            cancel: canCancel(r),
          })),
        };
      }
      if (op === "login") {
        check(str(x.u, 32) && str(x.password, 200), "Sign-in failed");
        let r = await one("select * from users where u=? and active", x.u);
        let digest = await pass(x.password, x.u);
        if (!r || !same(r.p, digest)) {
          check(false, "Sign-in failed");
        }
        let s = token();
        run(
          "delete from sessions where expires<=? or id=?",
          Date.now(),
          await hash(sid),
        );
        run(
          "insert into sessions values(?,?,?)",
          await hash(s),
          x.u,
          Date.now() + 28800000,
        );
        res.setHeader(
          "Set-Cookie",
          "em=" + s + "; Secure; HttpOnly; SameSite=Strict; Path=/",
        );
        return true;
      }
      if (op === "logout") {
        run("delete from sessions where id=?", await hash(sid));
        return true;
      }
      if (!user && op === "dashboard") return null;
      check(user, "Sign in");
      if (op === "password") {
        check(
          str(x.password, 160) &&
            x.password.length >= 14 &&
            (await pass(x.current, u)) ===
              (await one("select p from users where u=?", u)).p,
          "Check current password and use at least 14 characters",
        );
        run("update users set p=? where u=?", await pass(x.password, u), u);
        run("delete from sessions where u=?", u);
        return true;
      }
      if (root) {
        if(op==="vendorLeads"){
          const rows=await all("select * from vendor_leads order by id");
          return rows.map(({info,...r})=>({...parse(info),...r}));
        }
        if(op==="reviewLead"){
          check(num(x.id,1) && ["New","Reviewing","Follow up","Declined","Archived"].includes(x.stage)
            && typeof x.note==="string" && x.note.length<=500);
          check(await one("select id from vendor_leads where id=?",x.id));
          run("update vendor_leads set stage=?,note=?,updated=? where id=?",x.stage,x.note.trim(),now(),x.id);
          return true;
        }
        if (op === "newCity") {
          check(str(x.state) && str(x.name));
          let settings = seed.defaults(cats);
          citySettings(settings, x.areas, cats);
          return run(
            "insert into cities(state,name,status,areas,settings) values(?,?,'Not live',?,?)",
            x.state.trim(),
            x.name.trim(),
            json(x.areas),
            json(settings),
          ).lastInsertRowid;
        }
        if (op === "category") {
          check(str(x.name, 40) && units.includes(x.unit));
          run(
            "insert into categories values(?,?,?)",
            cats.length,
            x.name,
            x.unit,
          );
          for (let city of catalog()) {
            let settings = getCity(city.id).settings;
            settings.rules.push(
              seed.defaults([...cats, { id: cats.length }]).rules.at(-1),
            );
            run(
              "update cities set settings=? where id=?",
              json(settings),
              city.id,
            );
          }
          return true;
        }
      }
      let assignments =
        admin && !root
          ? await all("select city from assignments where u=?", u)
          : [];
      let cities = root
        ? catalog()
        : catalog().filter((c) =>
            admin
              ? assignments.some((r) => r.city === c.id)
              : c.id === user.city,
          );
      let cid = x.city ?? cities[0]?.id;
      check(
        cities.some((c) => c.id === cid),
        "Access denied",
      );
      let c = getCity(cid);
      if (op === "places" || op === "placePhoto")
        check(false, "Use the external Maps link");
      if (op === "dashboard") {
        let page = x.page ?? 0;
        check(num(page));
        let listings = await all(
          `select * from listings where city=? and (u=? or ?) and (u is null or u not in (select u from users where role='closed')) order by verified!='',id desc limit 13 offset ?`,
          cid,
          u,
          +admin,
          page * 12,
        );
        let items = await all(
          `select i.id,i.ref,i.lid,i.date,i.slot,i.status,i.a,i.b,i.c,i.orders,i.snapshot,i.commission,i.visited,e.plan${admin ? "" : ",e.phone"} from items i join listings l on l.id=i.lid left join events e using(ref) where l.city=? and (l.u=? or ?) order by i.id desc`,
          cid,
          u,
          +admin,
        );
        return {
          u,
          cities,
          city: c,
          cats,
          role: user.role,
          googleEnabled: false,
          admin,
          root,
          today: today(),
          languages: Object.keys(languagesData),
          items,
          more: listings.length > 12,
          listings: listings.slice(0, 12).map((r) => ({
            ...parse(r.data),
            id: r.id,
            kind: r.kind,
            verified: r.verified,
            owner: r.u,
            priestRef: admin && r.priest_ref ? "PR-"+r.priest_ref : null,
            phone: r.phone,
            gst: r.gst,
            consent: r.consent,
            photo: r.photo,
            stale:
              r.verified &&
              Date.parse(today()) - Date.parse(r.verified) >= 30 * 86400000,
          })),
          removals: await all(
            "select * from removals where city=? and (u=? or ?)",
            cid,
            u,
            +admin,
          ),
          users: admin
            ? await all(
                "select u,active,role,exists(select 1 from assignments a where a.u=users.u and a.city=?) assigned from users where (city=? and role='provider') or (? and role='city')",
                cid,
                cid,
                +root,
              )
            : [],
          waits: admin
            ? await all(
                "select id,name,contact,consent from waits where city=?",
                cid,
              )
            : [],
          history: admin
            ? await all(
                "select h.* from history h join items i on i.id=h.id join listings l on l.id=i.lid where l.city=? order by h.rowid desc limit 300",
                cid,
              )
            : [],
          reports: admin
            ? await all(
                `with v as (select source,count(*) n from visits where city=? group by source),
b as (select source,count(distinct e.ref) requests,sum(i.status='Confirmed') confirmed from events e join items i using(ref) where city=? group by source)
select source,coalesce(n,0) visits,coalesce(requests,0) requests,coalesce(confirmed,0) confirmed from v full outer join b using(source)`,
                cid,
                cid,
              )
            : [],
        };
      }
      if (admin) {
        if (op === "closeProvider") {
          check(
            await one(
              "select 1 from removals where city=? and u=?",
              cid,
              x.user,
            ),
            "Access denied",
          );
          check(
            !(await one(
              "select 1 from items i join listings l on i.lid=l.id where l.u=? and i.date>=? and i.status in ('Confirmed','Requested','Awaiting advance')",
              x.user,
              today(),
            )),
            "Resolve open commitments before removal",
          );
          run(
            "update listings set phone='',photo='',gst='',verified='',data=json_set(data,'$.name','Withdrawn','$.details','Removed') where u=?",
            x.user,
          );
          run("update users set active=0,p='',role='closed' where u=?", x.user);
          run("delete from sessions where u=?", x.user);
          run("delete from removals where u=?", x.user);
          return true;
        }
        if (op === "assign" && root) {
          check(
            await one("select 1 from users where u=? and role='city'", x.user),
          );
          if (x.revoke) {
            check(
              (
                await one(
                  "select count(*) n from assignments where u=?",
                  x.user,
                )
              ).n > 1,
              "Keep one assigned city",
            );
            run("delete from assignments where u=? and city=?", x.user, cid);
          } else
            run("insert or ignore into assignments values(?,?)", x.user, cid);
          return true;
        }
        if (op === "settings") {
          let settings = citySettings(x.settings, x.areas, cats);
          check(statuses.includes(x.status));
          for (let r of await all(
            "select distinct area from listings where city=?",
            cid,
          ))
            check(
              x.areas.some((a) => a.name === r.area),
              "Cannot remove an in-use locality",
            );
          if (x.status === "Live")
            for (let k of cats.slice(0, 5))
              check(
                (
                  await one(
                    "select count(distinct u) n from listings join users using(u) where listings.city=? and kind=? and verified!='' and active",
                    cid,
                    k.id,
                  )
                ).n >= settings.threshold,
                "Approve enough providers in every core category first",
              );
          run(
            "update cities set status=?,areas=?,settings=? where id=?",
            x.status,
            json(x.areas),
            json(settings),
            cid,
          );
          return true;
        }
        if (op === "create") {
          check(
            x.role === "provider" || (root && x.role === "city"),
            "Access denied",
          );
          return await create(x.user, x.role, cid);
        }
        if (op === "reset") {
          check(x.user !== u && await one("select 1 from users where u=? and role!='closed' and ((city=? and role='provider') or ?)", x.user, cid, +root), "Access denied");
          let password = token();
          run("update users set p=? where u=?", await pass(password, x.user), x.user);
          run("delete from sessions where u=?", x.user);
          return { u: x.user, password };
        }
        if (op === "toggle") {
          check(
            await one(
              "select 1 from users where u=? and ((city=? and role='provider') or (? and role='city'))",
              x.user,
              cid,
              +root,
            ),
            "Access denied",
          );
          run("update users set active=1-active where u=?", x.user);
          run("delete from sessions where u=?", x.user);
          return true;
        }
        if (op === "approve" || op === "reject") {
          let r = await one(
            "select * from listings where id=? and city=?",
            id,
            cid,
          );
          check(r, "Access denied");
          if (op === "reject") {
            check(!r.u);
            run("delete from listings where id=?", id);
            return true;
          }
          check(
            !r.u ||
              (!(await one("select 1 from removals where u=?", r.u)) &&
                (await one(
                  "select 1 from users where role='provider' and u=?",
                  r.u,
                ))),
            "Provider has withdrawn",
          );
          let account = r.u
            ? null
            : await create("vendor" + id + "-" + token(3), "provider", cid);
          let owner = r.u || account.u;
          run(
            "update listings set u=?,resource=?,verified=?,revision=revision+1 where id=?",
            owner,
            r.u ? r.resource : r.kind ? owner + "#" + r.kind : token(),
            r.verified ? "" : today(),
            id,
          );
          return account || true;
        }
        if (op === "record") {
          check(
            num(x.amount) &&
              (await one(
                "select 1 from items i join listings l on i.lid=l.id where i.id=? and l.city=? and ref is not null",
                id,
                cid,
              )),
            "Access denied",
          );
          run(
            "update items set commission=?,visited=? where id=?",
            x.amount,
            +!!x.visited,
            id,
          );
          audit(id, u, "Commission " + x.amount + " · visit " + !!x.visited);
          return true;
        }
      }
      check(!admin, "Access denied");
      if (op === "removeProvider") {
        run(
          "insert or ignore into removals(u,city,requested) values(?,?,?)",
          u,
          cid,
          now(),
        );
        run("update listings set verified='' where u=?", u);
        return true;
      }
      let row = await one(
        "select * from listings where id=? and city=? and u=?",
        x.lid || 0,
        cid,
        u,
      );
      if (op === "save") {
        check(
          !(await one("select 1 from removals where u=?", u)),
          "Removal pending",
        );
        check(!x.lid || (row && row.kind === x.kind), "Access denied");
        check(
          num(x.kind) &&
            phone(x.phone) &&
            typeof x.gst === "string" &&
            x.gst.length <= 50 &&
            x.consent === true,
        );
        let l = validate(x.data, cats[x.kind], c),
          photo = photoInput(x.photo);
        if (row) {
          for (let r of await all(
            "select distinct date,slot from items where resource=? and status in ('Confirmed','Blocked') and date>=?",
            row.resource,
            today(),
          )) {
            check(
              remaining(
                {
                  ...l,
                  resource: row.resource,
                  kind: x.kind,
                  history: await all(
                    "select * from items where resource=? and date=? and status in ('Confirmed','Blocked')",
                    row.resource,
                    r.date,
                  ),
                },
                r,
              ).left.every((v) => v >= 0),
              "Already committed",
            );
          }
          if (!x.kind)
            check(
              !(await one(
                "select 1 from items join events using(ref) where lid=? and date>=? and status='Confirmed' and json_extract(plan,'$.guests')>?",
                x.lid,
                today(),
                l.limit,
              )),
              "Already committed",
            );
          run(
            "update listings set data=?,photo=?,phone=?,gst=?,verified='',consent=?,revision=revision+1 where id=?",
            json(l),
            photo,
            x.phone,
            x.gst,
            now(),
            row.id,
          );
        } else addListing(cid, x.kind, u, l, x.phone, x.gst, photo);
        if (x.kind)
          for (let other of await all(
            "select * from listings where resource=? and id!=?",
            u + "#" + x.kind,
            row?.id || 0,
          )) {
            let d = parse(other.data);
            if (row) {
              for (let key of ["limit", "orders", "seats", "desks"])
                d[key] = l[key];
              run(
                "update listings set data=?,revision=revision+1 where id=?",
                json(d),
                other.id,
              );
            } else
              check(
                ["limit", "orders", "seats", "desks"].every(
                  (key) => d[key] === l[key],
                ),
                "Keep shared stock and order limits equal across packages",
              );
          }
        return true;
      }
      check(row, "Access denied");
      let l = parse(row.data);
      if (op === "block") {
        let { p, stock } = x;
        check(
          date(p.date) &&
            slots.includes(p.slot) &&
            Array.isArray(stock) &&
            stock.length === 4 &&
            stock.every((n) => num(n)) &&
            stock.some(Boolean) &&
            (!row.kind ? stock[0] === 1 : true),
        );
        insert(
          null,
          row,
          token(),
          p,
          stock,
          { name: l.name, id: row.id, kind: row.kind },
          u,
        );
        return true;
      }
      check(op === "status");
      let r = await one("select * from items where id=? and lid=?", id, row.id),
        s = x.status;
      check(r, "Access denied");
      if (r.status === "Blocked") check(s === "Released");
      else if (s === "Declined")
        check(["Requested", "Awaiting advance"].includes(r.status));
      else {
        let advance = parse(r.snapshot).advance;
        check(
          advance
            ? (r.status === "Requested" && s === "Awaiting advance") ||
                (r.status === "Awaiting advance" &&
                  s === "Confirmed" &&
                  x.verified === true)
            : r.status === "Requested" && s === "Confirmed",
          "Check acceptance and advance",
        );
        if (advance && s === "Confirmed") audit(id, u, "Advance verified");
      }
      change(id, u, s);
      return true;
    }

    const result = await api(x, sid, res);
    if (!pending.length) return result;
    try {
      await db.batch([
        prepare(
          "update revision set rev=case when rev=? then rev+1 else -1 end where id=1",
          version.results[0].rev,
        ),
        ...pending,
      ]);
      return result;
    } catch (e) {
      if (!/CHECK constraint failed/i.test(e.message)) throw e;
    }
  }
  check(false, "The booking changed. Please try again.");
}
