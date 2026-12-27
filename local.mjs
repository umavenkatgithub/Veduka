import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { pbkdf2Sync } from "node:crypto";
import assert from "node:assert/strict";
import app from "./dist/server/index.js";
const db = new DatabaseSync(":memory:");
db.exec(readFileSync("drizzle/0000_booking.sql", "utf8"));
db.exec(readFileSync("drizzle/0001_vendor_leads.sql","utf8"));
db.exec(readFileSync("drizzle/0002_priest.sql","utf8"));
const env = {
  OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY || "",
  OPENROUTER_MODEL: process.env.OPENROUTER_MODEL || "openai/gpt-4o-mini",
  APP_URL: "http://127.0.0.1:8787",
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
import {createServer} from "node:http";
createServer(async(req,res)=>{
 try{
  if(req.headers.host!=="127.0.0.1:8787"){res.writeHead(403).end();return}
  const body=[];
  for await(const chunk of req)body.push(chunk);
  const response=await app.fetch(new Request("http://127.0.0.1:8787"+req.url,{
   method:req.method,headers:req.headers,body:body.length?Buffer.concat(body):undefined
  }),env);
  const headers=Object.fromEntries(response.headers);
  if(headers["set-cookie"])headers["set-cookie"]=headers["set-cookie"].replace("; Secure;",";");
  res.writeHead(response.status,headers);
  res.end(Buffer.from(await response.arrayBuffer()));
 }catch{res.writeHead(500).end()}
}).listen(8787,"127.0.0.1",()=>console.log("Local demo at http://127.0.0.1:8787"));
