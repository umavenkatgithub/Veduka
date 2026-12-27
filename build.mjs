import fs from "node:fs";
const read = (f) => fs.readFileSync(f, "utf8");
const assets = Object.fromEntries(
  fs
    .readdirSync("web")
    .map((name) => [
      "/" + name,
      fs.readFileSync("web/" + name).toString("base64"),
    ]),
);
const worker = [
  "const assets=" + JSON.stringify(assets),
  "const languagesData=" + read("worker/languages.json"),
  read("web/model.js").split("if (typeof module")[0],
  read("worker/pricing.js")
    .split("\n")
    .slice(1)
    .join("\n")
    .split("module.exports")[0],
  "const seed=(()=>{" +
    read("worker/seed.js")
      .split("\n")
      .slice(1)
      .join("\n")
      .replace("module.exports =", "return ") +
    "})()",
  read("worker/bootstrap.js"),
  read("worker/api.js"),
  read("worker/ai.js"),
  read("worker/http.js"),
].join("\n;\n");
fs.mkdirSync("dist/server", { recursive: true });
fs.cpSync(".openai", "dist/.openai", { recursive: true });
fs.cpSync("drizzle", "dist/drizzle", { recursive: true });
fs.writeFileSync("dist/server/index.js", worker);
